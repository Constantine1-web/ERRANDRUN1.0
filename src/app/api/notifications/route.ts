import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAuth } from '@/lib/serverAuth';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';

export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireAuth(request);
    if (authCheck.response) return authCheck.response;

    const userId = authCheck.auth.user.id;
    const ip = getClientIp(request);
    const rate = checkRateLimit(`notifications-get:${userId || ip}`, 120, 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    const [{ data, error }, { count }] = await Promise.all([
      adminSupabase
        .from('notifications')
        .select('id, event_type, priority, title, body, related_entity_type, related_entity_id, is_read, created_at')
        .eq('recipient_user_id', userId)
        .order('created_at', { ascending: false })
        .limit(25),
      adminSupabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_user_id', userId)
        .eq('is_read', false),
    ]);

    if (error) {
      console.warn('Notifications fetch warning:', error);
      return NextResponse.json({ success: true, notifications: [], unreadCount: 0 });
    }

    return NextResponse.json({
      success: true,
      notifications: data || [],
      unreadCount: typeof count === 'number' ? count : 0,
    });
  } catch (err) {
    console.warn('Notifications GET error:', err);
    return NextResponse.json({ success: false, error: 'Failed to load notifications' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const authCheck = await requireAuth(request);
    if (authCheck.response) return authCheck.response;

    const userId = authCheck.auth.user.id;
    const ip = getClientIp(request);
    const rate = checkRateLimit(`notifications-patch:${userId || ip}`, 60, 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    const body = await request.json().catch(() => ({}));
    const { notificationId, markAllRead } = body as {
      notificationId?: string;
      markAllRead?: boolean;
    };

    if (markAllRead) {
      const { error } = await adminSupabase
        .from('notifications')
        .update({ is_read: true })
        .eq('recipient_user_id', userId)
        .eq('is_read', false);

      if (error) {
        return NextResponse.json({ success: false, error: 'Could not mark notifications read' }, { status: 500 });
      }
      return NextResponse.json({ success: true, unreadCount: 0 });
    }

    if (notificationId && typeof notificationId === 'string') {
      const { error } = await adminSupabase
        .from('notifications')
        .update({ is_read: true })
        .eq('id', notificationId)
        .eq('recipient_user_id', userId);

      if (error) {
        return NextResponse.json({ success: false, error: 'Could not update notification' }, { status: 500 });
      }

      const { count } = await adminSupabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_user_id', userId)
        .eq('is_read', false);

      return NextResponse.json({
        success: true,
        unreadCount: typeof count === 'number' ? count : 0,
      });
    }

    return NextResponse.json({ success: false, error: 'Specify notificationId or markAllRead' }, { status: 400 });
  } catch (err) {
    console.warn('Notifications PATCH error:', err);
    return NextResponse.json({ success: false, error: 'Failed to update notifications' }, { status: 500 });
  }
}
