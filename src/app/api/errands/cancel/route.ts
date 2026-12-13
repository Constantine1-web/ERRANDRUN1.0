import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireVerifiedStudent } from '@/lib/serverAuth';
import { CancelErrandSchema } from '@/lib/validations';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';

export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireVerifiedStudent(request);
    if (authCheck.response) return authCheck.response;

    const callerId = authCheck.auth.user.id;
    const isAdmin = authCheck.auth.profile?.role === 'admin';

    const ip = getClientIp(request);
    const rate = checkRateLimit(`cancel-errand:${callerId || ip}`, 20, 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    const body = await request.json();
    const parseResult = CancelErrandSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid cancellation request', details: parseResult.error.errors },
        { status: 400 }
      );
    }

    const { errandId, reason } = parseResult.data;

    // 1. Fetch errand
    const { data: errand, error: fetchError } = await adminSupabase
      .from('errands')
      .select('*')
      .eq('id', errandId)
      .single();

    if (fetchError || !errand) {
      return NextResponse.json({ success: false, error: 'Errand not found' }, { status: 404 });
    }

    // 2. Authorization check: Only requester or admin can cancel
    if (errand.requester_id !== callerId && !isAdmin) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: You do not own this errand request' },
        { status: 403 }
      );
    }

    if (errand.status === 'completed' || errand.status === 'cancelled') {
      return NextResponse.json(
        { success: false, error: `Cannot cancel an errand with status: ${errand.status}` },
        { status: 400 }
      );
    }

    if (errand.status === 'assigned' || errand.status === 'in_progress' || errand.status === 'arrived') {
      return NextResponse.json(
        {
          success: false,
          error: 'A runner is actively fulfilling this task. Please submit a dispute to resolve cancellation.',
        },
        { status: 400 }
      );
    }

    // 3. Mark errand as cancelled (guarded on current status to block races with runner accept)
    const { data: cancelled, error: updateError } = await adminSupabase
      .from('errands')
      .update({
        status: 'cancelled',
        notes: reason ? `Cancelled by requester: ${reason.slice(0, 300)}` : 'Cancelled by requester',
        updated_at: new Date().toISOString(),
      })
      .eq('id', errandId)
      .eq('status', errand.status)
      .select('id')
      .maybeSingle();

    if (!updateError && !cancelled) {
      return NextResponse.json(
        { success: false, error: 'Errand status changed (a runner may have just accepted it). Please refresh.' },
        { status: 409 }
      );
    }

    if (updateError) {
      console.warn('Errand cancel update error:', updateError);
      return NextResponse.json({ success: false, error: 'Failed to update errand status' }, { status: 500 });
    }

    // 4. Atomic escrow refund via Phase H ledger (Reserved 21000 -> Student Wallet 20000)
    //    Refunds both delivery fee and any escrowed item_budget.
    const totalRefund = Number(errand.total_fee || 0) + Number(errand.item_budget || 0);
    if (errand.status === 'unassigned' && totalRefund > 0) {
      const { error: refundError } = await adminSupabase.rpc('refund_errand_funds', {
        p_errand_id: errand.id,
        p_user_id: errand.requester_id,
        p_refund_kobo: Math.round(totalRefund * 100),
        p_reason: reason ? `Cancelled: ${reason.slice(0, 200)}` : 'Cancelled by requester',
      });

      if (refundError) {
        console.error('Refund RPC failed:', refundError);
        await adminSupabase.from('financial_incidents').insert({
          severity: 'HIGH',
          incident_type: 'REFUND_FAILED',
          expected_amount: Math.round(totalRefund * 100),
          user_id: errand.requester_id,
          resolution_notes: `Errand ${errand.id}: ${refundError.message}`,
        });
        return NextResponse.json({
          success: true,
          message: 'Errand cancelled. Your refund is pending admin review.',
          refundPending: true,
        });
      }

      {
        await adminSupabase.from('transactions').insert({
          user_id: errand.requester_id,
          amount: totalRefund,
          type: 'refund',
          status: 'success',
          reference: errand.id,
          description: `Refund for cancelled errand #${errand.id.slice(0, 8)}`,
          created_at: new Date().toISOString(),
        });
      }
    }

    return NextResponse.json({ success: true, message: 'Errand cancelled and escrow refunded successfully' });
  } catch (error: any) {
    console.warn('Cancel errand exception:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
