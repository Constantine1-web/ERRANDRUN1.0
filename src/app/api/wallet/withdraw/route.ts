import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAuth } from '@/lib/serverAuth';
import { WithdrawSchema } from '@/lib/validations';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';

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
        { success: false, error: 'Validation failed', details: parseResult.error.errors },
        { status: 400 }
      );
    }

    const { amount } = parseResult.data;
    const amountKobo = Math.round(amount * 100);
    const idempotencyKey = crypto.randomUUID();

    // Try atomic ledger RPC first; if RPC is not installed, debit wallets by user_id and record withdrawal
    const { data: rpcData, error: rpcError } = await adminSupabase.rpc('request_withdrawal', {
      p_user_id: userId,
      p_amount_kobo: amountKobo,
      p_idempotency_key: idempotencyKey
    });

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
          { status: 400 }
        );
      }

      const nextBalance = Number((currentBalance - amount).toFixed(2));
      const { error: updErr } = await adminSupabase
        .from('wallets')
        .update({ balance: nextBalance })
        .eq('user_id', userId);

      if (updErr) {
        return NextResponse.json(
          { success: false, error: updErr.message || 'Failed to update wallet balance' },
          { status: 500 }
        );
      }

      await adminSupabase
        .from('transactions')
        .insert({
          user_id: userId,
          amount,
          type: 'withdrawal',
          status: 'pending',
          reference: `WDR-${idempotencyKey.slice(0, 12).toUpperCase()}`,
          description: 'Wallet withdrawal request',
          created_at: new Date().toISOString(),
        })
        .then(() => {});

      return NextResponse.json({ success: true, operation_id: idempotencyKey, amount, balance: nextBalance });
    }

    return NextResponse.json({ success: true, operation_id: rpcData?.operation_id || idempotencyKey, amount });
  } catch (error: any) {
    console.warn('Withdrawal exception:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
