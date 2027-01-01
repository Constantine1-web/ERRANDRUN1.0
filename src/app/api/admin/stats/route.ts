import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAdmin } from '@/lib/serverAuth';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';

export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireAdmin(request);
    if (authCheck.response) return authCheck.response;

    const ip = getClientIp(request);
    const rate = checkRateLimit(`admin-stats:${ip}`, 30, 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    // 1. Total, completed, active, cancelled errands & completion timing
    const { data: errands, error: errandsError } = await adminSupabase
      .from('errands')
      .select('id, status, total_fee, platform_fee, runner_amount, created_at, actual_completion_time');

    if (errandsError) throw errandsError;

    const totalErrands = errands?.length || 0;
    const completedErrands = errands?.filter((e) => e.status === 'completed') || [];
    const cancelledErrands = errands?.filter((e) => e.status === 'cancelled') || [];
    const activeErrands =
      errands?.filter((e) => ['assigned', 'in_progress', 'arrived', 'unassigned'].includes(e.status)) || [];

    const totalRevenue = completedErrands.reduce((sum, e) => sum + Number(e.platform_fee || 0), 0);
    const totalVolume = completedErrands.reduce((sum, e) => sum + Number(e.total_fee || 0), 0);
    const totalRunnerPayouts = completedErrands.reduce((sum, e) => sum + Number(e.runner_amount || 0), 0);

    const terminalCount = completedErrands.length + cancelledErrands.length;
    const failureRatePercent =
      terminalCount > 0 ? Math.round((cancelledErrands.length / terminalCount) * 1000) / 10 : 0;

    const completionDurationsMin = completedErrands
      .map((e) => {
        if (!e.created_at || !e.actual_completion_time) return null;
        const diffMs = new Date(e.actual_completion_time).getTime() - new Date(e.created_at).getTime();
        return diffMs > 0 ? diffMs / 60000 : null;
      })
      .filter((v): v is number => v !== null);
    const averageCompletionMinutes =
      completionDurationsMin.length > 0
        ? Math.round(completionDurationsMin.reduce((a, b) => a + b, 0) / completionDurationsMin.length)
        : null;

    // 2. Verified runners count
    const { count: runnerCount, error: runnerError } = await adminSupabase
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .eq('role', 'runner');

    if (runnerError) throw runnerError;

    // 3. Pending applications count
    const { count: pendingAppsCount, error: pendingError } = await adminSupabase
      .from('runner_apps')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pending');

    if (pendingError) throw pendingError;

    // 4. Total users count
    const { count: userCount, error: userError } = await adminSupabase
      .from('profiles')
      .select('*', { count: 'exact', head: true });

    if (userError) throw userError;

    // 5. Open disputes count (best-effort)
    const { count: openDisputesCount } = await adminSupabase
      .from('disputes')
      .select('*', { count: 'exact', head: true })
      .in('status', ['open', 'under_review']);

    return NextResponse.json({
      success: true,
      stats: {
        totalErrands,
        completedCount: completedErrands.length,
        cancelledCount: cancelledErrands.length,
        activeCount: activeErrands.length,
        openDisputesCount: openDisputesCount || 0,
        failureRatePercent,
        averageCompletionMinutes,
        totalRevenue,
        totalVolume,
        totalRunnerPayouts,
        totalRunners: runnerCount || 0,
        pendingApplications: pendingAppsCount || 0,
        totalUsers: userCount || 0,
      },
    });
  } catch (error: any) {
    console.warn('Admin stats fetch error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
