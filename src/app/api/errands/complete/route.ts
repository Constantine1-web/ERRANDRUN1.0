import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAdmin } from '@/lib/serverAuth';

/**
 * Direct completion endpoint is strictly restricted to Administrators.
 * Standard errand deliveries must be completed via /api/tracking/complete using the customer's 4-digit Delivery PIN.
 */
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireAdmin(request);
    if (authCheck.response) return authCheck.response;

    const body = await request.json();
    const { errandId } = body;

    if (!errandId || typeof errandId !== 'string') {
      return NextResponse.json({ success: false, error: 'errandId is required' }, { status: 400 });
    }

    const { data: errand, error: fetchError } = await adminSupabase
      .from('errands')
      .select('id, requester_id, status, runner_id, runner_amount, total_fee, item_budget, actual_item_cost')
      .eq('id', errandId)
      .single();

    if (fetchError || !errand) {
      return NextResponse.json({ success: false, error: 'Errand not found' }, { status: 404 });
    }

    if (errand.status === 'completed') {
      return NextResponse.json({ success: false, error: 'Errand already completed' }, { status: 400 });
    }

    if (!errand.runner_id || !['assigned', 'in_progress', 'arrived'].includes(errand.status)) {
      return NextResponse.json(
        { success: false, error: `Only assigned/in-progress/arrived errands can be force-completed (status: ${errand.status})` },
        { status: 400 }
      );
    }

    // Settle escrow FIRST so a failed payout never leaves a 'completed' errand unpaid
    const totalKobo = Math.round(Number(errand.total_fee || 0) * 100);
    const runnerKobo = Math.round(Number(errand.runner_amount || 0) * 100);
    const itemBudget = Number(errand.item_budget || 0);
    const actualItemCost = Math.min(itemBudget, Math.max(0, Number(errand.actual_item_cost || 0)));
    const itemBudgetKobo = Math.round(itemBudget * 100);
    const actualItemCostKobo = Math.round(actualItemCost * 100);

    const { error: settleError } = itemBudgetKobo > 0
      ? await adminSupabase.rpc('settle_errand_with_item_budget', {
          p_errand_id: errand.id,
          p_requester_id: errand.requester_id,
          p_runner_id: errand.runner_id,
          p_delivery_total_kobo: totalKobo,
          p_runner_cut_kobo: runnerKobo,
          p_platform_fee_kobo: totalKobo - runnerKobo,
          p_item_budget_kobo: itemBudgetKobo,
          p_actual_item_cost_kobo: actualItemCostKobo,
        })
      : await adminSupabase.rpc('settle_errand_funds', {
          p_errand_id: errand.id,
          p_runner_id: errand.runner_id,
          p_total_kobo: totalKobo,
          p_runner_cut_kobo: runnerKobo,
          p_platform_fee_kobo: totalKobo - runnerKobo,
        });

    if (settleError) {
      return NextResponse.json({ success: false, error: `Settlement failed: ${settleError.message}` }, { status: 400 });
    }

    const { error: updateError } = await adminSupabase
      .from('errands')
      .update({ status: 'completed', actual_completion_time: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', errandId);

    if (updateError) {
      return NextResponse.json({ success: false, error: 'Failed to complete errand' }, { status: 500 });
    }

    // Legacy activity feed entry (ledger is the source of truth)
    await adminSupabase.from('transactions').insert({
      user_id: errand.runner_id,
      amount: errand.runner_amount,
      type: 'payout',
      status: 'success',
      reference: errand.id,
      description: `Admin manual completion payout for errand #${errand.id.slice(0, 8)}`,
      created_at: new Date().toISOString(),
    });

    return NextResponse.json({ success: true, message: 'Errand completed by administrator.' });
  } catch (error: any) {
    console.warn('Errand admin completion error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
