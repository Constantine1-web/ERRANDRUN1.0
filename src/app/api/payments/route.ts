import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAuth } from '@/lib/serverAuth';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';
import { ensureUserProfileAndWallet, settlePaystackFunding } from '@/lib/paystackSettlement';
import axios from 'axios';

function resolveAppUrl(request: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const origin = request.nextUrl?.origin;
  if (origin && origin !== 'null') return origin.replace(/\/+$/, '');
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return 'http://localhost:3000';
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
      return NextResponse.json(
        { success: false, error: 'Paystack is not configured yet. Add PAYSTACK_SECRET_KEY in Vercel Environment Variables.' },
        { status: 503 },
      );
    }

    await ensureUserProfileAndWallet(
      userId,
      payerEmail,
      authCheck.auth.profile?.full_name || (authCheck.auth.user.user_metadata?.full_name as string),
    );

    // 1. Initialize Paystack checkout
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
      const detail =
        paystackError?.response?.data?.message ||
        paystackError?.message ||
        'Failed to initialize payment with Paystack';
      console.warn('Paystack initialize error:', paystackError?.response?.data || paystackError);
      return NextResponse.json({ success: false, error: detail }, { status: 502 });
    }

    const reference = paystackInitData.reference as string;

    // 2. Record pending payment (best-effort across `payments` and `transactions`)
    let paymentId: string | null = null;
    const { data: paymentRow } = await adminSupabase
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

    if (paymentRow?.id) {
      paymentId = paymentRow.id;
    } else {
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
 * GET: Verify Paystack payment by reference and settle wallet balance idempotently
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
      return NextResponse.json(
        { success: false, error: `Paystack status: ${paystackData?.status || 'unsuccessful'}` },
        { status: 400 },
      );
    }

    const callerId = authCheck.auth.user.id;
    const callerEmail = authCheck.auth.user.email?.toLowerCase();
    const metaUserId = paystackData?.metadata?.userId || paystackData?.metadata?.user_id;
    const customerEmail = paystackData?.customer?.email?.toLowerCase();
    const metaErrandId = paystackData?.metadata?.errandId || null;

    if (metaUserId && metaUserId !== callerId) {
      return NextResponse.json({ success: false, error: 'This payment belongs to a different account' }, { status: 403 });
    }
    if (!metaUserId && customerEmail && callerEmail && customerEmail !== callerEmail) {
      return NextResponse.json({ success: false, error: 'Payment email does not match your account' }, { status: 403 });
    }

    const result = await settlePaystackFunding({
      userId: callerId,
      email: authCheck.auth.user.email,
      fullName: authCheck.auth.profile?.full_name || (authCheck.auth.user.user_metadata?.full_name as string),
      reference,
      amountKobo: Number(paystackData.amount || 0),
      feesKobo: Number(paystackData.fees || 0),
      errandId: metaErrandId,
    });

    if (result.error) {
      return NextResponse.json({ success: false, error: result.error }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      credited: result.credited,
      alreadyProcessed: result.alreadyProcessed,
      balance: result.newBalance,
      data: paystackData,
    });
  } catch (error: any) {
    const detail = error?.response?.data?.message || error?.message || 'Internal server error';
    console.warn('Payment verify GET error:', detail);
    return NextResponse.json({ success: false, error: detail }, { status: 500 });
  }
}
