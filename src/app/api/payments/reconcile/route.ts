import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/serverAuth';
import { settlePaystackFunding } from '@/lib/paystackSettlement';
import axios from 'axios';

/**
 * POST /api/payments/reconcile
 * Checks Paystack for recent successful transactions belonging to the authenticated user
 * (optionally for a specific reference) and credits any uncredited top-ups idempotently.
 */
export async function POST(request: NextRequest) {
  const authCheck = await requireAuth(request);
  if (authCheck.response) return authCheck.response;

  const paystackSecretKey = process.env.PAYSTACK_SECRET_KEY || '';
  if (!paystackSecretKey) {
    return NextResponse.json(
      { success: false, error: 'Paystack is not configured on the server.' },
      { status: 503 },
    );
  }

  const user = authCheck.auth.user;
  const userEmail = user.email?.toLowerCase() || '';

  try {
    const body = await request.json().catch(() => ({}));
    const specificReference = typeof body?.reference === 'string' ? body.reference.trim() : '';

    const candidateTxs: any[] = [];

    if (specificReference) {
      const verifyRes = await axios.get(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(specificReference)}`,
        { headers: { Authorization: `Bearer ${paystackSecretKey}` } },
      );
      if (verifyRes.data?.data?.status === 'success') {
        candidateTxs.push(verifyRes.data.data);
      }
    } else {
      const listRes = await axios.get(
        'https://api.paystack.co/transaction?status=success&perPage=30',
        { headers: { Authorization: `Bearer ${paystackSecretKey}` } },
      );
      const rows = Array.isArray(listRes.data?.data) ? listRes.data.data : [];
      for (const tx of rows) {
        const metaUid = tx?.metadata?.userId || tx?.metadata?.user_id;
        const txEmail = tx?.customer?.email?.toLowerCase() || '';
        if (metaUid === user.id || (!metaUid && userEmail && txEmail === userEmail)) {
          candidateTxs.push(tx);
        }
      }
    }

    let creditedCount = 0;
    let creditedNaira = 0;
    let latestBalance: number | null = null;

    for (const tx of candidateTxs) {
      const metaUid = tx?.metadata?.userId || tx?.metadata?.user_id;
      const txEmail = tx?.customer?.email?.toLowerCase() || '';

      // Ownership guard
      if (metaUid && metaUid !== user.id) continue;
      if (!metaUid && userEmail && txEmail && txEmail !== userEmail) continue;

      const settled = await settlePaystackFunding({
        userId: user.id,
        email: user.email,
        fullName: authCheck.auth.profile?.full_name || (user.user_metadata?.full_name as string),
        reference: tx.reference,
        amountKobo: Number(tx.amount || 0),
        feesKobo: Number(tx.fees || 0),
        errandId: tx?.metadata?.errandId || null,
      });

      if (settled.newBalance !== null) {
        latestBalance = settled.newBalance;
      }
      if (settled.credited) {
        creditedCount += 1;
        creditedNaira += Number(tx.amount || 0) / 100;
      }
    }

    return NextResponse.json({
      success: true,
      checked: candidateTxs.length,
      creditedCount,
      creditedNaira,
      balance: latestBalance,
    });
  } catch (err: any) {
    const detail = err?.response?.data?.message || err?.message || 'Reconciliation failed';
    return NextResponse.json({ success: false, error: detail }, { status: 500 });
  }
}
