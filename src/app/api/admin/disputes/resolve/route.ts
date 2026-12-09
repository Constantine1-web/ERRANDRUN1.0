import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAdmin } from '@/lib/serverAuth';
import { AdminDisputeResolveSchema } from '@/lib/validations';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';

export async function POST(req: NextRequest) {
  try {
    const authCheck = await requireAdmin(req);
    if (authCheck.response) return authCheck.response;

    const ip = getClientIp(req);
    const rate = checkRateLimit(`admin-resolve:${ip}`, 30, 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    const body = await req.json();
    const parseResult = AdminDisputeResolveSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid dispute resolution payload', details: parseResult.error.errors },
        { status: 400 }
      );
    }

    const { disputeId, resolutionType, resolutionAmount, adminNotes, addRunnerStrike, addCustomerStrike } = parseResult.data;

    // 1. Fetch dispute and linked errand
    const { data: dispute, error: fetchDisputeError } = await adminSupabase
      .from('disputes')
      .select('*, errands(*)')
      .eq('id', disputeId)
      .single();

    if (fetchDisputeError || !dispute) {
      return NextResponse.json({ success: false, error: 'Dispute record not found' }, { status: 404 });
    }

    const errand = dispute.errands;
    if (!errand) {
      return NextResponse.json({ success: false, error: 'Linked errand not found' }, { status: 404 });
    }

    if (errand.status === 'completed' || errand.status === 'cancelled') {
      return NextResponse.json(
        { success: false, error: `Escrow already settled for this errand (status: ${errand.status})` },
        { status: 409 }
      );
    }

    // Compute the escrow split (kobo). Every kobo held in escrow (delivery + item budget) must land somewhere.
    //  - refund:          100% back to requester
    //  - partial_refund:  requester gets resolutionAmount; remainder split 80/20 runner/platform
    //  - compensation:    runner gets resolutionAmount; remainder back to requester; no platform fee
    //  - no_action:       normal release (runner_amount + actual_item_cost / platform_fee / unused item budget) if a runner exists, else full refund
    const deliveryKobo = Math.round(Number(errand.total_fee || 0) * 100);
    const itemBudgetKobo = Math.round(Number(errand.item_budget || 0) * 100);
    const actualItemCostKobo = Math.min(itemBudgetKobo, Math.max(0, Math.round(Number(errand.actual_item_cost || 0) * 100)));
    const totalKobo = deliveryKobo + itemBudgetKobo;
    const amountKobo = Math.min(totalKobo, Math.round(Number(resolutionAmount || 0) * 100));
    const hasRunner = Boolean(errand.runner_id);
    let refundKobo = 0;
    let runnerKobo = 0;
    let platformKobo = 0;

    if (resolutionType === 'refund' || !hasRunner) {
      refundKobo = totalKobo;
    } else if (resolutionType === 'partial_refund') {
      refundKobo = amountKobo;
      runnerKobo = Math.round((totalKobo - refundKobo) * 0.8);
      platformKobo = totalKobo - refundKobo - runnerKobo;
    } else if (resolutionType === 'compensation') {
      runnerKobo = amountKobo;
      refundKobo = totalKobo - runnerKobo;
    } else {
      const deliveryRunnerKobo = Math.round(Number(errand.runner_amount || 0) * 100);
      runnerKobo = deliveryRunnerKobo + actualItemCostKobo;
      platformKobo = deliveryKobo - deliveryRunnerKobo;
      refundKobo = itemBudgetKobo - actualItemCostKobo;
    }

    if (totalKobo > 0) {
      const { error: splitError } = await adminSupabase.rpc('resolve_dispute_escrow', {
        p_errand_id: errand.id,
        p_requester_id: errand.requester_id,
        p_runner_id: errand.runner_id || null,
        p_requester_refund_kobo: refundKobo,
        p_runner_payout_kobo: runnerKobo,
        p_platform_fee_kobo: platformKobo,
      });
      if (splitError) {
        return NextResponse.json({ success: false, error: `Escrow split failed: ${splitError.message}` }, { status: 400 });
      }
    }

    // 2. Process Runner Strike
    if (addRunnerStrike && errand.runner_id) {
      const { data: runnerProfile } = await adminSupabase
        .from('profiles')
        .select('strikes')
        .eq('id', errand.runner_id)
        .single();
      const currentStrikes = runnerProfile?.strikes || 0;
      await adminSupabase.from('profiles').update({ strikes: currentStrikes + 1 }).eq('id', errand.runner_id);
    }

    // 3. Process Customer Strike
    if (addCustomerStrike && errand.requester_id) {
      const { data: customerProfile } = await adminSupabase
        .from('profiles')
        .select('strikes')
        .eq('id', errand.requester_id)
        .single();
      const currentStrikes = customerProfile?.strikes || 0;
      await adminSupabase.from('profiles').update({ strikes: currentStrikes + 1 }).eq('id', errand.requester_id);
    }

    // 4. Resolve the errand status (record the actual split)
    const payout = runnerKobo / 100;
    const newStatus = runnerKobo > 0 ? 'completed' : 'cancelled';

    await adminSupabase
      .from('errands')
      .update({
        status: newStatus,
        runner_amount: payout,
        platform_fee: platformKobo / 100,
        updated_at: new Date().toISOString(),
      })
      .eq('id', errand.id);

    // 5. Update dispute record
    await adminSupabase
      .from('disputes')
      .update({
        status: 'resolved',
        resolution_type: resolutionType,
        resolution_amount: resolutionType === 'partial_refund' ? refundKobo / 100 : payout,
        admin_notes: adminNotes ? String(adminNotes).slice(0, 1000) : `Resolved by admin: ${authCheck.auth.user.email}`,
        resolved_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', disputeId);

    return NextResponse.json({ success: true, message: 'Dispute resolved successfully' });
  } catch (error: any) {
    console.warn('Dispute resolution error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
