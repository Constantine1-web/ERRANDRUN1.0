import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAuth } from '@/lib/serverAuth';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireAuth(request);
    if (authCheck.response) return authCheck.response;

    const userId = authCheck.auth.user.id;
    const ip = getClientIp(request);
    const rate = checkRateLimit(`session-log:${userId}:${ip}`, 60, 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    const body = await request.json();
    const { sessionId, logoutAt, durationSeconds } = body;

    if (!sessionId || typeof sessionId !== 'string' || !UUID_REGEX.test(sessionId)) {
      return NextResponse.json({ success: false, error: 'Missing or invalid sessionId' }, { status: 400 });
    }

    const duration =
      typeof durationSeconds === 'number' && Number.isFinite(durationSeconds) && durationSeconds >= 0
        ? Math.min(Math.floor(durationSeconds), 60 * 60 * 24 * 7)
        : null;
    const logout = logoutAt && typeof logoutAt === 'string' ? logoutAt : new Date().toISOString();

    // Only close the authenticated caller's own open session
    const { error } = await adminSupabase
      .from('sessions')
      .update({
        logout_at: logout,
        duration_seconds: duration,
      })
      .eq('id', sessionId)
      .eq('user_id', userId)
      .is('logout_at', null);

    if (error) {
      console.warn('Session logging update non-fatal warning:', error.message);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.warn('Unexpected error in session logger:', error);
    return NextResponse.json({ success: true, warning: 'Handled gracefully' });
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}
