import { adminSupabase } from '@/lib/serverAuth';

/**
 * Ensures the user has both a `profiles` row (satisfying NOT NULL constraints)
 * and a `wallets` row so FK constraints on payments, transactions, and wallets never fail.
 */
export async function ensureUserProfileAndWallet(
  userId: string,
  email?: string | null,
  fullName?: string | null,
) {
  const { data: existingProfile } = await adminSupabase
    .from('profiles')
    .select('id')
    .eq('id', userId)
    .maybeSingle();

  if (!existingProfile) {
    const fallbackName = fullName?.trim() || email?.split('@')[0] || 'Student';
    const fallbackMatric = `UNIUYO-${userId.slice(0, 8).toUpperCase()}`;

    const { error: profErr } = await adminSupabase.from('profiles').insert({
      id: userId,
      full_name: fallbackName,
      student_id: fallbackMatric,
      phone_number: '00000000000',
      role: 'user',
      verification_status: 'pending',
    });

    if (profErr) {
      console.warn('ensureUserProfile insert warning:', profErr.message);
    }
  }

  const { data: existingWallet } = await adminSupabase
    .from('wallets')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();

  if (!existingWallet) {
    const { error: walErr } = await adminSupabase.from('wallets').insert({
      user_id: userId,
      balance: 0,
      total_earned: 0,
      total_spent: 0,
    });
    if (walErr) {
      console.warn('ensureUserWallet insert warning:', walErr.message);
    }
  }
}

export interface SettleFundingResult {
  credited: boolean;
  alreadyProcessed: boolean;
  newBalance: number | null;
  error?: string;
}

/**
 * Idempotently settles a verified Paystack funding transaction for a user.
 * Safe against concurrent browser callback + webhook calls:
 * - Uses `payments` and `transactions` unique reference claiming
 * - Always queries/updates `wallets` by `user_id` (works whether PK is `id` or `user_id`)
 * - Guarantees `wallets.balance` actually reflects the Naira credit even if `process_funding` RPC
 *   is missing or does not update the wallet projection.
 */
export async function settlePaystackFunding(params: {
  userId: string;
  email?: string | null;
  fullName?: string | null;
  reference: string;
  amountKobo: number;
  feesKobo?: number;
  errandId?: string | null;
}): Promise<SettleFundingResult> {
  const { userId, email, fullName, reference, amountKobo, feesKobo = 0, errandId = null } = params;
  const amountNaira = Number((amountKobo / 100).toFixed(2));

  await ensureUserProfileAndWallet(userId, email, fullName);

  // 1. Check if already settled in `payments`, `transactions`, or `financial_operations`
  const [payCheck, txCheck, opCheck] = await Promise.all([
    adminSupabase
      .from('payments')
      .select('id, status, errand_id')
      .eq('reference', reference)
      .maybeSingle(),
    adminSupabase
      .from('transactions')
      .select('id, status')
      .eq('reference', reference)
      .maybeSingle(),
    adminSupabase
      .from('financial_operations')
      .select('id, status')
      .eq('provider_reference', reference)
      .eq('operation_type', 'FUNDING')
      .maybeSingle(),
  ]);

  if (
    payCheck.data?.status === 'completed' ||
    txCheck.data?.status === 'success' ||
    opCheck.data?.status === 'COMPLETED'
  ) {
    const { data: w } = await adminSupabase
      .from('wallets')
      .select('balance')
      .eq('user_id', userId)
      .maybeSingle();
    return {
      credited: false,
      alreadyProcessed: true,
      newBalance: w ? Number(w.balance || 0) : null,
    };
  }

  // 2. Atomically claim the pending record (or insert a completed one)
  let claimed = false;

  if (payCheck.data?.status === 'pending') {
    const { data: claimedPay } = await adminSupabase
      .from('payments')
      .update({ status: 'completed', completed_at: new Date().toISOString() })
      .eq('reference', reference)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle();
    if (claimedPay) claimed = true;
  } else if (!payCheck.data) {
    const { data: insertedPay, error: payInsErr } = await adminSupabase
      .from('payments')
      .insert({
        user_id: userId,
        errand_id: errandId,
        amount: amountNaira,
        payment_method: 'paystack',
        status: 'completed',
        reference,
        created_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
      })
      .select('id')
      .maybeSingle();

    if (!payInsErr && insertedPay) {
      claimed = true;
    } else if (payInsErr?.code === '23505') {
      // Concurrent request won the unique reference race
      const { data: w } = await adminSupabase
        .from('wallets')
        .select('balance')
        .eq('user_id', userId)
        .maybeSingle();
      return { credited: false, alreadyProcessed: true, newBalance: w ? Number(w.balance || 0) : null };
    }
  }

  // Mirror into `transactions` for compatibility / fallback lock
  if (txCheck.data?.status === 'pending') {
    const { data: claimedTx } = await adminSupabase
      .from('transactions')
      .update({ status: 'success', description: 'Paystack Wallet Top-up' })
      .eq('reference', reference)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle();
    if (claimedTx) claimed = true;
  } else if (!txCheck.data) {
    const { error: txInsErr } = await adminSupabase.from('transactions').insert({
      user_id: userId,
      amount: amountNaira,
      type: 'topup',
      status: 'success',
      reference,
      description: 'Paystack Wallet Top-up',
      created_at: new Date().toISOString(),
    });
    if (!txInsErr) claimed = true;
  }

  if (!claimed) {
    return {
      credited: false,
      alreadyProcessed: false,
      newBalance: null,
      error: 'Could not claim payment reference in database',
    };
  }

  // 3. If this payment was directly for an errand, activate the errand
  const resolvedErrandId = errandId || payCheck.data?.errand_id || null;
  if (resolvedErrandId) {
    await adminSupabase
      .from('errands')
      .update({ status: 'unassigned' })
      .eq('id', resolvedErrandId);
    return { credited: true, alreadyProcessed: false, newBalance: null };
  }

  // 4. Credit wallet & ledger, verifying `wallets.balance` genuinely increases
  const { data: beforeWallet } = await adminSupabase
    .from('wallets')
    .select('balance')
    .eq('user_id', userId)
    .maybeSingle();
  const beforeBalance = Number(beforeWallet?.balance || 0);

  const { error: rpcErr } = await adminSupabase.rpc('process_funding', {
    p_user_id: userId,
    p_amount_kobo: amountKobo,
    p_fee_kobo: feesKobo,
    p_provider_reference: reference,
  });

  const { data: afterRpcWallet } = await adminSupabase
    .from('wallets')
    .select('balance')
    .eq('user_id', userId)
    .maybeSingle();
  const afterRpcBalance = Number(afterRpcWallet?.balance || 0);

  // If process_funding failed OR didn't update wallets.balance, update wallets.balance directly
  if (rpcErr || afterRpcBalance < beforeBalance + amountNaira - 0.01) {
    const targetBalance = Number((beforeBalance + amountNaira).toFixed(2));
    const { error: updateErr } = await adminSupabase
      .from('wallets')
      .update({ balance: targetBalance })
      .eq('user_id', userId);

    if (updateErr) {
      return {
        credited: false,
        alreadyProcessed: false,
        newBalance: beforeBalance,
        error: `Wallet balance update failed: ${updateErr.message}`,
      };
    }

    // Best-effort ledger log in financial_operations so Wallet Ledger displays this top-up
    await adminSupabase
      .from('financial_operations')
      .insert({
        operation_type: 'FUNDING',
        idempotency_key: `funding_${reference}`,
        status: 'COMPLETED',
        amount_kobo: amountKobo,
        user_id: userId,
        provider_reference: reference,
        completed_at: new Date().toISOString(),
      })
      .then(() => {});

    return { credited: true, alreadyProcessed: false, newBalance: targetBalance };
  }

  return { credited: true, alreadyProcessed: false, newBalance: afterRpcBalance };
}
