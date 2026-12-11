import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAuth } from '@/lib/serverAuth';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';
import axios from 'axios';

function resolveAppUrl(request: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const origin = request.nextUrl?.origin;
  if (origin && origin !== 'null') return origin.replace(/\/+$/, '');
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return 'http://localhost:3000';
}

async function creditWalletIdempotently(
  userId: string,
  amountNaira: number,
  amountKobo: number,
  feesKobo: number,
  reference: string,
) {
  // Prefer the double-entry ledger RPC if installed; fall back to atomic wallet upsert
  const { error: rpcErr } = await adminSupabase.rpc('process_funding', {
    p_user_id: userId,
    p_amount_kobo: amountKobo,
    p_fee_kobo: feesKobo,
    p_provider_reference: reference,
  });

  if (!rpcErr) return;

  const { data: wallet } = await adminSupabase
    .from('wallets')
    .select('id, balance')
    .eq('user_id', userId)
    .maybeSingle();

  if (wallet) {
    const newBal = Number(wallet.balance || 0) + Number(amountNaira);
    await adminSupabase.from('wallets').update({ balance: newBal }).eq('id', wallet.id);
  } else {
    await adminSupabase.from('wallets').insert({
      user_id: userId,
      balance: Number(amountNaira),
      total_earned: 0,
      total_spent: 0,
    });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireAuth(request);
    if (authCheck.response) return authCheck.response;

    const userId = authCheck.auth.user.id;
    const paystackSecretKey = process.env.PAYSTACK_SECRET_KEY || '';
    const appUrl = resolveAppUrl(request);

    const ip = getClientIp(request);
    const rate = checkRateLimit(`payment-init:${userId || ip}`, 10, 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    const body = await request.json();
    const { amount, email, errandId, metadata } = body;

    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount < 100 || numAmount > 1000000) {
      return NextResponse.json(
        { success: false, error: 'Invalid amount. Minimum is ₦100 and maximum is ₦1,000,000' },
        { status: 400 },
      );
    }

    const payerEmail = email || authCheck.auth.user.email;
    if (!payerEmail || typeof payerEmail !== 'string') {
      return NextResponse.json({ success: false, error: 'Valid email is required' }, { status: 400 });
    }

    if (!paystackSecretKey) {
      console.warn('PAYSTACK_SECRET_KEY is not set');
      return NextResponse.json(
        { success: false, error: 'Paystack is not configured yet. Add PAYSTACK_SECRET_KEY in Vercel Environment Variables.' },
        { status: 503 },
      );
    }

    // Ensure user has a profiles row so FK constraints on payments/transactions/wallets never fail
    await adminSupabase
      .from('profiles')
      .upsert(
        {
          id: userId,
          full_name:
            authCheck.auth.profile?.full_name ||
            (authCheck.auth.user.user_metadata?.full_name as string) ||
            payerEmail.split('@')[0] ||
            'Student',
          role: authCheck.auth.profile?.role || 'user',
          verification_status: authCheck.auth.profile?.verification_status || 'pending',
        },
        { onConflict: 'id', ignoreDuplicates: true },
      );

    // 1. Initialize Paystack checkout first to obtain authoritative reference & checkout URL
    let paystackInitData: any;
    try {
      const response = await axios.post(
        'https://api.paystack.co/transaction/initialize',
        {
          email: payerEmail,
          amount: Math.round(numAmount * 100), // Kobo
          currency: 'NGN',
          metadata: {
            userId,
            errandId: errandId || null,
            ...(typeof metadata === 'object' && metadata !== null ? metadata : {}),
          },
          channels: ['card', 'bank_transfer', 'ussd'],
          callback_url: errandId
            ? `${appUrl}/dashboard/user/errand/${errandId}`
            : `${appUrl}/dashboard/wallet`,
        },
        {
          headers: {
            Authorization: `Bearer ${paystackSecretKey}`,
            'Content-Type': 'application/json',
          },
        },
      );

      paystackInitData = response.data?.data;
      if (!paystackInitData?.authorization_url || !paystackInitData?.reference) {
        throw new Error('Invalid response returned by Paystack');
      }
    } catch (paystackError: any) {
      const detail = paystackError?.response?.data?.message || paystackError?.message || 'Failed to initialize payment with Paystack';
      console.warn('Paystack initialize error:', paystackError?.response?.data || paystackError);
      return NextResponse.json({ success: false, error: detail }, { status: 502 });
    }

    const reference = paystackInitData.reference as string;

    // 2. Persist pending payment record (try `payments`, fall back gracefully to `transactions`)
    let paymentId: string | null = null;
    const { data: paymentRow, error: paymentsErr } = await adminSupabase
      .from('payments')
      .insert([
        {
          user_id: userId,
          errand_id: errandId || null,
          amount: numAmount,
          payment_method: 'paystack',
          status: 'pending',
          reference,
          created_at: new Date().toISOString(),
        },
      ])
      .select('id')
      .maybeSingle();

    if (!paymentsErr && paymentRow?.id) {
      paymentId = paymentRow.id;
    } else {
      console.warn('payments table insert skipped, recording in transactions:', paymentsErr?.message);
      const { data: txRow } = await adminSupabase
        .from('transactions')
        .insert([
          {
            user_id: userId,
            amount: numAmount,
            type: 'topup',
            status: 'pending',
            reference,
            description: 'Paystack Wallet Top-up (pending)',
            created_at: new Date().toISOString(),
          },
        ])
        .select('id')
        .maybeSingle();

      if (txRow?.id) paymentId = txRow.id;
    }

    return NextResponse.json({
      success: true,
      data: paystackInitData,
      paymentId,
    });
  } catch (error: any) {
    console.warn('Payment initialization error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * GET: Verify Paystack payment by reference (idempotent across payments, transactions, and webhook)
 */
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireAuth(request);
    if (authCheck.response) return authCheck.response;

    const paystackSecretKey = process.env.PAYSTACK_SECRET_KEY || '';
    const { searchParams } = new URL(request.url);
    const reference = searchParams.get('reference') || searchParams.get('trxref');

    if (!reference) {
      return NextResponse.json({ success: false, error: 'Missing reference parameter' }, { status: 400 });
    }

    if (!paystackSecretKey) {
      return NextResponse.json({ success: false, error: 'Paystack is not configured on the server' }, { status: 503 });
    }

    const response = await axios.get(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: { Authorization: `Bearer ${paystackSecretKey}` },
      },
    );

    const paystackData = response.data?.data;

    if (paystackData?.status !== 'success') {
      return NextResponse.json({ success: false, error: 'Payment verification failed' }, { status: 400 });
    }

    const callerId = authCheck.auth.user.id;
    const metaUserId = paystackData?.metadata?.userId || paystackData?.metadata?.user_id;
    const metaErrandId = paystackData?.metadata?.errandId || null;

    if (metaUserId && metaUserId !== callerId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const amountKobo = Number(paystackData.amount || 0);
    const amountNaira = amountKobo / 100;
    const feesKobo = Number(paystackData.fees || 0);

    // 1. Check `payments` table first for atomic pending -> completed claim
    const { data: existingPayment } = await adminSupabase
      .from('payments')
      .select('id, user_id, errand_id, amount, status')
      .eq('reference', reference)
      .maybeSingle();

    if (existingPayment) {
      if (existingPayment.user_id !== callerId) {
        return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
      }
      if (existingPayment.status === 'completed') {
        return NextResponse.json({ success: true, alreadyProcessed: true, data: paystackData });
      }

      const { data: claimed } = await adminSupabase
        .from('payments')
        .update({ status: 'completed', completed_at: new Date().toISOString() })
        .eq('reference', reference)
        .eq('status', 'pending')
        .select('id, user_id, errand_id, amount')
        .maybeSingle();

      if (claimed) {
        if (claimed.errand_id) {
          await adminSupabase.from('errands').update({ status: 'unassigned' }).eq('id', claimed.errand_id);
        } else {
          await creditWalletIdempotently(claimed.user_id, Number(claimed.amount), amountKobo, feesKobo, reference);
        }
      }

      return NextResponse.json({ success: true, data: paystackData });
    }

    // 2. Fallback: claim via `transactions` table (idempotent by reference)
    const { data: existingTx } = await adminSupabase
      .from('transactions')
      .select('id, user_id, status')
      .eq('reference', reference)
      .maybeSingle();

    if (existingTx?.status === 'success') {
      return NextResponse.json({ success: true, alreadyProcessed: true, data: paystackData });
    }

    let shouldCredit = false;
    if (existingTx?.status === 'pending') {
      const { data: claimedTx } = await adminSupabase
        .from('transactions')
        .update({ status: 'success', description: 'Paystack Wallet Top-up' })
        .eq('reference', reference)
        .eq('status', 'pending')
        .select('id')
        .maybeSingle();
      shouldCredit = Boolean(claimedTx);
    } else {
      const { error: insErr } = await adminSupabase.from('transactions').insert({
        user_id: callerId,
        amount: amountNaira,
        type: 'topup',
        status: 'success',
        reference,
        description: 'Paystack Wallet Top-up',
        created_at: new Date().toISOString(),
      });
      shouldCredit = !insErr;
    }

    if (shouldCredit) {
      if (metaErrandId) {
        await adminSupabase.from('errands').update({ status: 'unassigned' }).eq('id', metaErrandId);
      } else {
        await creditWalletIdempotently(callerId, amountNaira, amountKobo, feesKobo, reference);
      }
    }

    return NextResponse.json({ success: true, data: paystackData });
  } catch (error: any) {
    console.warn('Payment verify GET error:', error?.response?.data || error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
