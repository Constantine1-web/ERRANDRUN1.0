import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAuth } from '@/lib/serverAuth';
import { ensureUserProfileAndWallet } from '@/lib/paystackSettlement';
import axios from 'axios';

export const dynamic = 'force-dynamic';

/**
 * GET /api/wallet/bank-account
 * Returns the authenticated user's saved bank account details.
 */
export async function GET(request: NextRequest) {
  const authCheck = await requireAuth(request);
  if (authCheck.response) return authCheck.response;

  const userId = authCheck.auth.user.id;

  // Query with extended columns first, fall back to base columns if migration hasn't run yet
  let data: any = null;
  const fullRes = await adminSupabase
    .from('profiles')
    .select('bank_name, bank_code, account_number, account_name, paystack_recipient_code, bank_verified_at')
    .eq('id', userId)
    .maybeSingle();

  if (!fullRes.error) {
    data = fullRes.data;
  } else {
    const baseRes = await adminSupabase
      .from('profiles')
      .select('bank_name, account_number, account_name')
      .eq('id', userId)
      .maybeSingle();
    data = baseRes.data;
  }

  const linked = Boolean(data?.account_number && data?.bank_name && data?.account_name);

  return NextResponse.json({
    success: true,
    linked,
    bankAccount: linked
      ? {
          bankName: data.bank_name,
          bankCode: data.bank_code || null,
          accountNumber: data.account_number,
          accountName: data.account_name,
          recipientCode: data.paystack_recipient_code || null,
          verifiedAt: data.bank_verified_at || null,
        }
      : null,
  });
}

/**
 * POST /api/wallet/bank-account
 * action: 'resolve' -> Verifies a 10-digit Nigerian NUBAN via Paystack and returns official account_name
 * action: 'save'    -> Verifies NUBAN, creates Paystack Transfer Recipient, and saves to profiles
 */
export async function POST(request: NextRequest) {
  const authCheck = await requireAuth(request);
  if (authCheck.response) return authCheck.response;

  const user = authCheck.auth.user;
  const paystackSecretKey = process.env.PAYSTACK_SECRET_KEY || '';

  if (!paystackSecretKey) {
    return NextResponse.json(
      { success: false, error: 'Paystack is not configured on the server.' },
      { status: 503 },
    );
  }

  try {
    const body = await request.json();
    const action = body?.action === 'save' ? 'save' : 'resolve';
    const bankCode = typeof body?.bankCode === 'string' ? body.bankCode.trim() : '';
    const bankName = typeof body?.bankName === 'string' ? body.bankName.trim() : '';
    const accountNumber = typeof body?.accountNumber === 'string' ? body.accountNumber.replace(/\D/g, '') : '';

    if (!bankCode) {
      return NextResponse.json({ success: false, error: 'Please select a bank.' }, { status: 400 });
    }
    if (!/^\d{10}$/.test(accountNumber)) {
      return NextResponse.json(
        { success: false, error: 'Account number must be exactly 10 digits.' },
        { status: 400 },
      );
    }

    // 1. Resolve account name via Paystack NUBAN API
    let resolvedAccountName = '';
    try {
      const resolveRes = await axios.get(
        `https://api.paystack.co/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
        {
          headers: { Authorization: `Bearer ${paystackSecretKey}` },
          timeout: 10000,
        },
      );

      if (!resolveRes.data?.status || !resolveRes.data?.data?.account_name) {
        return NextResponse.json(
          { success: false, error: 'Could not verify account number with that bank.' },
          { status: 400 },
        );
      }
      resolvedAccountName = String(resolveRes.data.data.account_name).trim();
    } catch (resolveErr: any) {
      const msg =
        resolveErr?.response?.data?.message ||
        'Account number could not be verified. Double-check the bank and 10-digit account number.';
      return NextResponse.json({ success: false, error: msg }, { status: 400 });
    }

    if (action === 'resolve') {
      return NextResponse.json({
        success: true,
        accountName: resolvedAccountName,
        accountNumber,
        bankCode,
      });
    }

    // 2. action === 'save': Create Paystack Transfer Recipient
    let recipientCode: string | null = null;
    try {
      const recipientRes = await axios.post(
        'https://api.paystack.co/transferrecipient',
        {
          type: 'nuban',
          name: resolvedAccountName,
          account_number: accountNumber,
          bank_code: bankCode,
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
      recipientCode = recipientRes.data?.data?.recipient_code || null;
    } catch (recErr: any) {
      console.warn('Paystack transferrecipient creation warning:', recErr?.response?.data || recErr?.message);
      // Do not block linking the verified bank account if Paystack starter business restricts recipient creation
    }

    await ensureUserProfileAndWallet(
      user.id,
      user.email,
      authCheck.auth.profile?.full_name || (user.user_metadata?.full_name as string),
    );

    const verifiedAt = new Date().toISOString();

    // Save full payload first; fall back to base columns if bank_payout_accounts.sql hasn't been run yet
    const fullUpdate = await adminSupabase
      .from('profiles')
      .update({
        bank_name: bankName || bankCode,
        bank_code: bankCode,
        account_number: accountNumber,
        account_name: resolvedAccountName,
        paystack_recipient_code: recipientCode,
        bank_verified_at: verifiedAt,
        updated_at: verifiedAt,
      })
      .eq('id', user.id);

    if (fullUpdate.error) {
      const baseUpdate = await adminSupabase
        .from('profiles')
        .update({
          bank_name: bankName || bankCode,
          account_number: accountNumber,
          account_name: resolvedAccountName,
          updated_at: verifiedAt,
        })
        .eq('id', user.id);

      if (baseUpdate.error) {
        return NextResponse.json(
          { success: false, error: baseUpdate.error.message || 'Could not save bank details.' },
          { status: 500 },
        );
      }
    }

    return NextResponse.json({
      success: true,
      bankAccount: {
        bankName: bankName || bankCode,
        bankCode,
        accountNumber,
        accountName: resolvedAccountName,
        recipientCode,
        verifiedAt,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Bank verification failed.' },
      { status: 500 },
    );
  }
}
