import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAuth } from '@/lib/serverAuth';
import { WithdrawSchema } from '@/lib/validations';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';
import axios from 'axios';

export async function POST(req: NextRequest) {
  try {
    const authCheck = await requireAuth(req);
    if (authCheck.response) return authCheck.response;

    const userId = authCheck.auth.user.id;

    // Rate limit: max 5 withdrawal requests per 10 minutes per user
    const ip = getClientIp(req);
    const rate = checkRateLimit(`withdraw:${userId || ip}`, 5, 10 * 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    const body = await req.json();
    const parseResult = WithdrawSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { success: false, error: parseResult.error.errors[0]?.message || 'Validation failed', details: parseResult.error.errors },
        { status: 400 },
      );
    }

    const { amount } = parseResult.data;
    const amountKobo = Math.round(amount * 100);
    const idempotencyKey = crypto.randomUUID();
    const reference = `WDR-${idempotencyKey.replace(/-/g, '').slice(0, 14).toUpperCase()}`;

    // 1. Verify the user has a linked & verified bank account
    let bankProfile: any = null;
    const fullProf = await adminSupabase
      .from('profiles')
      .select('bank_name, bank_code, account_number, account_name, paystack_recipient_code')
      .eq('id', userId)
      .maybeSingle();

    if (!fullProf.error) {
      bankProfile = fullProf.data;
    } else {
      const baseProf = await adminSupabase
        .from('profiles')
        .select('bank_name, account_number, account_name')
        .eq('id', userId)
        .maybeSingle();
      bankProfile = baseProf.data;
    }

    if (!bankProfile?.account_number || !bankProfile?.bank_name || !bankProfile?.account_name) {
      return NextResponse.json(
        {
          success: false,
          code: 'BANK_NOT_LINKED',
          error: 'Please link and verify your Nigerian bank account first before requesting a payout.',
        },
        { status: 400 },
      );
    }

    // 2. Debit user wallet atomically (RPC first, clean user_id fallback)
    const { data: rpcData, error: rpcError } = await adminSupabase.rpc('request_withdrawal', {
      p_user_id: userId,
      p_amount_kobo: amountKobo,
      p_idempotency_key: idempotencyKey,
    });

    let newBalance: number | null = null;
    let txId: string | null = null;

    if (rpcError) {
      const { data: wallet } = await adminSupabase
        .from('wallets')
        .select('balance')
        .eq('user_id', userId)
        .maybeSingle();

      const currentBalance = Number(wallet?.balance || 0);
      if (currentBalance < amount) {
        return NextResponse.json(
          { success: false, error: 'Insufficient wallet balance for withdrawal.' },
          { status: 400 },
        );
      }

      newBalance = Number((currentBalance - amount).toFixed(2));
      const { error: updErr } = await adminSupabase
        .from('wallets')
        .update({ balance: newBalance })
        .eq('user_id', userId);

      if (updErr) {
        return NextResponse.json(
          { success: false, error: updErr.message || 'Failed to update wallet balance' },
          { status: 500 },
        );
      }

      const { data: txRow } = await adminSupabase
        .from('transactions')
        .insert({
          user_id: userId,
          amount,
          type: 'withdrawal',
          status: 'pending',
          reference,
          description: `Payout to ${bankProfile.bank_name} (${bankProfile.account_number})`,
          created_at: new Date().toISOString(),
        })
        .select('id')
        .maybeSingle();
      txId = txRow?.id || null;
    } else {
      const { data: w } = await adminSupabase
        .from('wallets')
        .select('balance')
        .eq('user_id', userId)
        .maybeSingle();
      newBalance = w ? Number(w.balance || 0) : null;
    }

    // 3. Attempt real Paystack Bank Transfer if secret key + recipient/bank_code are available
    const paystackSecretKey = process.env.PAYSTACK_SECRET_KEY || '';
    let transferred = false;
    let transferCode: string | null = null;
    let transferNote = `Queued for disbursement to ${bankProfile.bank_name} (${bankProfile.account_number}).`;

    if (paystackSecretKey) {
      let recipientCode: string | null = bankProfile.paystack_recipient_code || null;

      if (!recipientCode && bankProfile.bank_code) {
        try {
          const recRes = await axios.post(
            'https://api.paystack.co/transferrecipient',
            {
              type: 'nuban',
              name: bankProfile.account_name,
              account_number: bankProfile.account_number,
              bank_code: bankProfile.bank_code,
              currency: 'NGN',
            },
            {
              headers: {
                Authorization: `Bearer ${paystackSecretKey}`,
                'Content-Type': 'application/json',
              },
              timeout: 10000,
            },
          );
          recipientCode = recRes.data?.data?.recipient_code || null;
          if (recipientCode) {
            await adminSupabase
              .from('profiles')
              .update({ paystack_recipient_code: recipientCode })
              .eq('id', userId)
              .then(() => {});
          }
        } catch (recErr: any) {
          console.warn('Paystack transferrecipient on withdraw warning:', recErr?.response?.data || recErr?.message);
        }
      }

      if (recipientCode) {
        try {
          const transferRes = await axios.post(
            'https://api.paystack.co/transfer',
            {
              source: 'balance',
              amount: amountKobo,
              recipient: recipientCode,
              reference,
              reason: `ErrandRun payout for ${bankProfile.account_name}`,
            },
            {
              headers: {
                Authorization: `Bearer ${paystackSecretKey}`,
                'Content-Type': 'application/json',
              },
              timeout: 12000,
            },
          );

          if (transferRes.data?.status && transferRes.data?.data?.transfer_code) {
            transferred = true;
            transferCode = transferRes.data.data.transfer_code;
            transferNote = `₦${amount.toLocaleString()} transfer initiated to ${bankProfile.bank_name} (${bankProfile.account_number}).`;

            if (txId) {
              await adminSupabase
                .from('transactions')
                .update({
                  status: 'success',
                  description: `Paystack transfer (${transferCode}) to ${bankProfile.bank_name} (${bankProfile.account_number})`,
                })
                .eq('id', txId);
            }
          }
        } catch (trErr: any) {
          const psMsg = trErr?.response?.data?.message || 'Paystack transfer pending admin settlement';
          console.warn('Paystack live transfer notice:', psMsg);
          transferNote = `Payout queued for manual disbursement to ${bankProfile.bank_name} (${bankProfile.account_number}). Paystack note: ${psMsg}`;
        }
      }
    }

    return NextResponse.json({
      success: true,
      transferred,
      transferCode,
      operation_id: rpcData?.operation_id || idempotencyKey,
      amount,
      balance: newBalance,
      message: transferNote,
    });
  } catch (error: any) {
    console.warn('Withdrawal exception:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
