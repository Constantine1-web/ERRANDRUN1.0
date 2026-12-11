import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAuth } from '@/lib/serverAuth';

export const dynamic = 'force-dynamic';

/**
 * GET /api/wallet/summary
 * Returns the authenticated user's authoritative wallet balance, career totals,
 * and recent ledger operations via service-role lookup scoped strictly to auth.user.id.
 * Prevents client-side RLS gaps on `wallets` or `financial_operations` from showing ₦0.
 */
export async function GET(request: NextRequest) {
  const authCheck = await requireAuth(request);
  if (authCheck.response) return authCheck.response;

  const userId = authCheck.auth.user.id;

  try {
    const [walletRes, opsRes, txRes] = await Promise.all([
      adminSupabase
        .from('wallets')
        .select('balance, total_earned, total_spent')
        .eq('user_id', userId)
        .maybeSingle(),
      adminSupabase
        .from('financial_operations')
        .select('id, operation_type, amount_kobo, status, errand_id, provider_reference, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(20),
      adminSupabase
        .from('transactions')
        .select('id, type, amount, status, reference, created_at')
        .eq('user_id', userId)
        .eq('status', 'success')
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    const wallet = walletRes.data
      ? {
          balance: Number(walletRes.data.balance || 0),
          total_earned: Number(walletRes.data.total_earned || 0),
          total_spent: Number(walletRes.data.total_spent || 0),
        }
      : { balance: 0, total_earned: 0, total_spent: 0 };

    // Use financial_operations when present; otherwise map completed transactions into the same shape
    let operations = Array.isArray(opsRes.data) ? opsRes.data : [];
    if (operations.length === 0 && Array.isArray(txRes.data) && txRes.data.length > 0) {
      operations = txRes.data.map((tx: any) => ({
        id: tx.id,
        operation_type:
          tx.type === 'topup'
            ? 'FUNDING'
            : tx.type === 'withdrawal'
            ? 'WITHDRAWAL'
            : tx.type === 'refund'
            ? 'REFUND'
            : tx.type === 'escrow_hold'
            ? 'RESERVATION'
            : 'SETTLEMENT',
        amount_kobo: Math.round(Number(tx.amount || 0) * 100),
        status: 'COMPLETED',
        errand_id: null,
        provider_reference: tx.reference || null,
        created_at: tx.created_at,
      }));
    }

    return NextResponse.json(
      {
        success: true,
        wallet,
        operations,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      },
    );
  } catch (err: any) {
    console.warn('Wallet summary error:', err?.message || err);
    return NextResponse.json({ success: false, error: 'Could not load wallet summary' }, { status: 500 });
  }
}
