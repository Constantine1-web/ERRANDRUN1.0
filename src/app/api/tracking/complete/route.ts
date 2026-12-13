import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireRunner } from '@/lib/serverAuth';
import { VerifyPinSchema } from '@/lib/validations';
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/rateLimit';

export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRunner(request);
    if (authCheck.response) return authCheck.response;

    const runnerId = authCheck.auth.user.id;

    const body = await request.json();
    const parseResult = VerifyPinSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { success: false, error: 'Validation failed', details: parseResult.error.errors },
        { status: 400 }
      );
    }

    const { errandId, pin } = parseResult.data;

    // Rate limit PIN attempts: max 5 attempts per errand per 15 minutes (Anti-Brute Force)
    const pinRate = checkRateLimit(`pin-attempt:${errandId}`, 5, 15 * 60 * 1000);
    if (!pinRate.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: 'Maximum PIN verification attempts exceeded. For security, please contact support or the requester.',
          retryAfterSeconds: pinRate.resetTime,
        },
        { status: 429 }
      );
    }

    // 1. Fetch Errand and verify runner assignment
    const { data: errand, error: fetchError } = await adminSupabase
      .from('errands')
      .select('id, requester_id, status, arrived_at, pin_used_at, runner_id, runner_amount, platform_fee, total_fee, item_budget, actual_item_cost')
      .eq('id', errandId)
      .eq('runner_id', runnerId)
      .single();

    if (fetchError || !errand) {
      return NextResponse.json(
        { success: false, error: 'Errand not found or you are not the assigned runner' },
        { status: 404 }
      );
    }

    if (errand.status === 'completed' || errand.pin_used_at) {
      return NextResponse.json(
        { success: false, error: 'This errand has already been verified and completed.' },
        { status: 409 }
      );
    }

    // Critical security gate: Runner arrival MUST be recorded before PIN verification / escrow release
    if (errand.status !== 'arrived' || !errand.arrived_at) {
      return NextResponse.json(
        {
          success: false,
          error: `Arrival must be confirmed before verifying delivery PIN. Current status: ${errand.status}`,
        },
        { status: 409 }
      );
    }

    // 2. Fetch canonical verification PIN from server-only errand_pins
    const { data: pinRecord } = await adminSupabase
      .from('errand_pins')
      .select('pin_code, used_at')
      .eq('errand_id', errandId)
      .maybeSingle();

    if (pinRecord?.used_at) {
      return NextResponse.json(
        { success: false, error: 'Verification PIN has already been used.' },
        { status: 409 }
      );
    }

    const expectedPin = pinRecord?.pin_code;
    if (!expectedPin) {
      return NextResponse.json(
        { success: false, error: 'Verification code is unavailable for this errand.' },
        { status: 409 }
      );
    }

    if (expectedPin !== pin) {
      return NextResponse.json(
        {
          success: false,
          error: `Incorrect Delivery PIN. ${pinRate.remaining} attempt(s) remaining before security lockout.`,
          attemptsRemaining: pinRate.remaining,
        },
        { status: 400 }
      );
    }

    const completedAt = new Date().toISOString();

    // 3. Atomically mark as completed ONLY while status === 'arrived' and pin_used_at IS NULL
    const { data: updatedErrand, error: updateError } = await adminSupabase
      .from('errands')
      .update({
        status: 'completed',
        pin_used_at: completedAt,
        actual_completion_time: completedAt,
        updated_at: completedAt,
      })
      .eq('id', errandId)
      .eq('runner_id', runnerId)
      .eq('status', 'arrived')
      .is('pin_used_at', null)
      .select('id, requester_id, runner_amount, total_fee, item_budget, actual_item_cost')
      .maybeSingle();

    if (updateError) {
      return NextResponse.json({ success: false, error: 'Failed to update delivery status' }, { status: 500 });
    }

    if (!updatedErrand) {
      return NextResponse.json(
        { success: false, error: 'Duplicate verification rejected: errand was already settled.' },
        { status: 409 }
      );
    }

    if (pinRecord) {
      await adminSupabase
        .from('errand_pins')
        .update({ used_at: completedAt })
        .eq('errand_id', errandId)
        .is('used_at', null);
    }

    // 4. Atomic settlement via Phase H ledger (supports Two-Bucket Escrow item reimbursement + change refund)
    const payoutAmount = Number(updatedErrand.runner_amount || 0);
    const totalKobo = Math.round(Number(updatedErrand.total_fee || 0) * 100);
    const runnerKobo = Math.round(payoutAmount * 100);
    const itemBudget = Number(updatedErrand.item_budget || 0);
    const actualItemCost = Math.min(itemBudget, Math.max(0, Number(updatedErrand.actual_item_cost || 0)));
    const itemBudgetKobo = Math.round(itemBudget * 100);
    const actualItemCostKobo = Math.round(actualItemCost * 100);
    const changeRefunded = Math.max(0, itemBudget - actualItemCost);

    const { error: settleError } = itemBudgetKobo > 0
      ? await adminSupabase.rpc('settle_errand_with_item_budget', {
          p_errand_id: errandId,
          p_requester_id: errand.requester_id,
          p_runner_id: runnerId,
          p_delivery_total_kobo: totalKobo,
          p_runner_cut_kobo: runnerKobo,
          p_platform_fee_kobo: totalKobo - runnerKobo,
          p_item_budget_kobo: itemBudgetKobo,
          p_actual_item_cost_kobo: actualItemCostKobo,
        })
      : await adminSupabase.rpc('settle_errand_funds', {
          p_errand_id: errandId,
          p_runner_id: runnerId,
          p_total_kobo: totalKobo,
          p_runner_cut_kobo: runnerKobo,
          p_platform_fee_kobo: totalKobo - runnerKobo,
        });

    if (settleError) {
      // Delivery is confirmed but payout failed (e.g. payouts circuit breaker).
      // Log an incident for admin follow-up instead of silently dropping it.
      console.error('Settlement RPC failed:', settleError);
      await adminSupabase.from('financial_incidents').insert({
        severity: 'HIGH',
        incident_type: 'SETTLEMENT_FAILED',
        expected_amount: runnerKobo + actualItemCostKobo,
        user_id: runnerId,
        resolution_notes: `Errand ${errandId}: ${settleError.message}`,
      });
      return NextResponse.json({
        success: true,
        message: 'Delivery confirmed. Payout is pending admin review.',
        runnerAmount: payoutAmount,
        reimbursementAmount: actualItemCost,
        changeRefunded,
        payoutPending: true,
      });
    }

    {
      // Legacy activity feed entry (ledger is the source of truth)
      await adminSupabase.from('transactions').insert({
        user_id: runnerId,
        amount: payoutAmount + actualItemCost,
        type: 'payout',
        status: 'success',
        reference: errandId,
        description: actualItemCost > 0
          ? `Payout (₦${payoutAmount.toLocaleString()}) + Item Reimbursement (₦${actualItemCost.toLocaleString()}) for errand #${errandId.slice(0, 8)}`
          : `Payout for completing errand #${errandId.slice(0, 8)}`,
        created_at: new Date().toISOString(),
      });

      if (changeRefunded > 0) {
        await adminSupabase.from('transactions').insert({
          user_id: errand.requester_id,
          amount: changeRefunded,
          type: 'refund',
          status: 'success',
          reference: errandId,
          description: `Unused item budget refund for errand #${errandId.slice(0, 8)}`,
          created_at: new Date().toISOString(),
        });
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Delivery confirmed and payout credited successfully',
      runnerAmount: payoutAmount,
      reimbursementAmount: actualItemCost,
      changeRefunded,
    });
  } catch (error: any) {
    console.warn('Delivery completion error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
