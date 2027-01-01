import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, isCronAuthorized, requireAdmin } from '@/lib/serverAuth';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';

export async function POST(request: NextRequest) {
  try {
    if (!isCronAuthorized(request)) {
      const authCheck = await requireAdmin(request);
      if (authCheck.response) return authCheck.response;
    }

    const ip = getClientIp(request);
    const rate = checkRateLimit(`auto-release:${ip}`, 6, 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    // 1. Find all errands that are 'assigned' but haven't progressed to 'in_progress' for over 2 hours
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

    const { data: expiredErrands, error: fetchError } = await adminSupabase
      .from('errands')
      .select('id')
      .eq('status', 'assigned')
      .lt('updated_at', twoHoursAgo);

    if (fetchError) {
      console.warn('Auto-release fetch error:', fetchError);
      return NextResponse.json({ success: false, error: 'Failed to fetch expired errands' }, { status: 500 });
    }

    if (!expiredErrands || expiredErrands.length === 0) {
      return NextResponse.json({ success: true, message: 'No expired errands found', releasedCount: 0 });
    }

    const expiredIds = expiredErrands.map((e) => e.id);

    // 2. Return them to the open board. Escrow stays reserved (21000) and the
    //    80/20 split is preserved, so the next runner who accepts is paid correctly.
    //    (Previously runner_amount/platform_fee were zeroed, which could settle at ₦0.)
    const { error: updateError } = await adminSupabase
      .from('errands')
      .update({
        status: 'unassigned',
        runner_id: null,
        updated_at: new Date().toISOString(),
      })
      .in('id', expiredIds)
      .eq('status', 'assigned');

    if (updateError) {
      console.warn('Auto-release update error:', updateError);
      return NextResponse.json({ success: false, error: 'Failed to release errands' }, { status: 500 });
    }

    return NextResponse.json({ success: true, releasedCount: expiredIds.length });
  } catch (error) {
    console.warn('Auto-release error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
