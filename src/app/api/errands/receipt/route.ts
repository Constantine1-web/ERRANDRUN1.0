import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireRunner } from '@/lib/serverAuth';
import { SubmitReceiptSchema } from '@/lib/validations';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';

/**
 * Allows the assigned runner to record the actual item purchase cost and
 * optional receipt photo URL for a Two-Bucket Escrow errand.
 */
export async function POST(req: NextRequest) {
  try {
    const authCheck = await requireRunner(req);
    if (authCheck.response) return authCheck.response;

    const runnerId = authCheck.auth.user.id;
    const ip = getClientIp(req);
    const rate = checkRateLimit(`errand-receipt:${runnerId || ip}`, 20, 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    const body = await req.json();
    const parseResult = SubmitReceiptSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { success: false, error: 'Validation failed', details: parseResult.error.errors },
        { status: 400 }
      );
    }

    const { errandId, actualItemCost, receiptPhotoUrl } = parseResult.data;

    const { data: errand, error: fetchError } = await adminSupabase
      .from('errands')
      .select('id, runner_id, status, item_budget')
      .eq('id', errandId)
      .eq('runner_id', runnerId)
      .single();

    if (fetchError || !errand) {
      return NextResponse.json(
        { success: false, error: 'Errand not found or you are not the assigned runner' },
        { status: 404 }
      );
    }

    if (!['assigned', 'in_progress', 'arrived'].includes(errand.status)) {
      return NextResponse.json(
        { success: false, error: `Cannot update receipt for errand in status: ${errand.status}` },
        { status: 400 }
      );
    }

    const itemBudget = Number(errand.item_budget || 0);
    if (itemBudget <= 0) {
      return NextResponse.json(
        { success: false, error: 'This errand does not have an escrowed item purchase budget' },
        { status: 400 }
      );
    }

    const roundedCost = Math.round(actualItemCost * 100) / 100;
    if (roundedCost > itemBudget) {
      return NextResponse.json(
        {
          success: false,
          error: `Actual item cost (₦${roundedCost.toLocaleString()}) cannot exceed the escrowed item budget (₦${itemBudget.toLocaleString()}).`,
        },
        { status: 400 }
      );
    }

    const { data: updated, error: updateError } = await adminSupabase
      .from('errands')
      .update({
        actual_item_cost: roundedCost,
        receipt_photo_url: receiptPhotoUrl || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', errandId)
      .eq('runner_id', runnerId)
      .select('id, item_budget, actual_item_cost, receipt_photo_url')
      .single();

    if (updateError || !updated) {
      console.warn('Receipt update failed:', updateError);
      return NextResponse.json({ success: false, error: 'Failed to save receipt details' }, { status: 500 });
    }

    const expectedChangeRefund = Math.max(0, itemBudget - roundedCost);

    return NextResponse.json({
      success: true,
      errand: updated,
      expectedChangeRefund,
    });
  } catch (error: any) {
    console.warn('Receipt submission exception:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
