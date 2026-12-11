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

  // Fallback when process_funding RPC is unavailable or already handled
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

    // 1. Create pending payment record in database
    const { data: payment, error: dbError } = await adminSupabase
      .from('payments')
      .insert([
        {
          user_id: userId,
          errand_id: errandId || null,
          amount: numAmount,
          payment_method: 'paystack',
          status: 'pending',
          created_at: new Date().toISOString(),
        },
      ])
      .select()
      .single();

    if (dbError || !payment) {
      console.warn('Payment record insert error:', dbError);
      return NextResponse.json({ success: false, error: 'Failed to initialize payment record' }, { status: 500 });
    }

    // 2. Initialize Paystack checkout
    try {
      const response = await axios.post(
        'https://api.paystack.co/transaction/initialize',
        {
          email: payerEmail,
          amount: Math.round(numAmount * 100), // Kobo
          currency: 'NGN',
          metadata: {
            userId,
            paymentId: payment.id,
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

      await adminSupabase
        .from('payments')
        .update({ reference: response.data.data.reference })
        .eq('id', payment.id);

      return NextResponse.json({
        success: true,
        data: response.data.data,
        paymentId: payment.id,
      });
    } catch (paystackError: any) {
      const detail = paystackError?.response?.data?.message || 'Failed to initialize payment with Paystack';
      console.warn('Paystack initialize error:', paystackError?.response?.data || paystackError);
      await adminSupabase.from('payments').update({ status: 'failed' }).eq('id', payment.id);
      return NextResponse.json({ success: false, error: detail }, { status: 502 });
    }
  } catch (error: any) {
    console.warn('Payment initialization error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * GET: Verify Paystack payment by reference (idempotent with webhook)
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

    if (paystackData?.status === 'success') {
      // Ensure caller owns this payment record
      const { data: existingPayment } = await adminSupabase
        .from('payments')
        .select('id, user_id, errand_id, amount, status')
        .eq('reference', reference)
        .maybeSingle();

      if (existingPayment && existingPayment.user_id !== authCheck.auth.user.id) {
        return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
      }

      // Atomically claim the pending payment so neither callback nor webhook can double-credit
      const { data: claimedPayment } = await adminSupabase
        .from('payments')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString(),
        })
        .eq('reference', reference)
        .eq('status', 'pending')
        .select('id, user_id, errand_id, amount')
        .maybeSingle();

      if (claimedPayment) {
        if (claimedPayment.errand_id) {
          await adminSupabase
            .from('errands')
            .update({ status: 'unassigned' })
            .eq('id', claimedPayment.errand_id);
        } else {
          const amountKobo = Number(paystackData.amount || Math.round(Number(claimedPayment.amount) * 100));
          const feesKobo = Number(paystackData.fees || 0);
          await creditWalletIdempotently(
            claimedPayment.user_id,
            Number(claimedPayment.amount),
            amountKobo,
            feesKobo,
            reference,
          );
        }
      }

      return NextResponse.json({ success: true, data: paystackData });
    }

    return NextResponse.json({ success: false, error: 'Payment verification failed' }, { status: 400 });
  } catch (error: any) {
    console.warn('Payment verify GET error:', error?.response?.data || error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
