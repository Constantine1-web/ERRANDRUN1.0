import { NextRequest, NextResponse } from 'next/server';
import { dispatchOutboxNow } from '@/lib/notifications/processOutbox';
import { adminSupabase, requireRunner } from '@/lib/serverAuth';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';
import { z } from 'zod';

const QuickIssueSchema = z.object({
  errandId: z.string().uuid('Invalid errand ID format'),
  issueType: z.enum(['VENDOR_CLOSED', 'ITEM_OUT_OF_STOCK', 'RECIPIENT_UNREACHABLE']),
  notes: z.string().trim().max(500).optional(),
});

const ISSUE_LABELS: Record<string, string> = {
  VENDOR_CLOSED: 'Vendor / Cafeteria is closed',
  ITEM_OUT_OF_STOCK: 'Requested item is out of stock (awaiting substitution)',
  RECIPIENT_UNREACHABLE: 'Recipient unreachable at drop-off (10-min countdown started)',
};

/**
 * Structured Quick-Issue Resolution for Runners (Chowdeck-style edge cases).
 */
export async function POST(req: NextRequest) {
  try {
    const authCheck = await requireRunner(req);
    if (authCheck.response) return authCheck.response;

    const runnerId = authCheck.auth.user.id;
    const ip = getClientIp(req);
    const rate = checkRateLimit(`errand-issue:${runnerId || ip}`, 15, 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    const body = await req.json();
    const parseResult = QuickIssueSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { success: false, error: 'Validation failed', details: parseResult.error.errors },
        { status: 400 }
      );
    }

    const { errandId, issueType, notes } = parseResult.data;

    const { data: errand, error: fetchError } = await adminSupabase
      .from('errands')
      .select('id, requester_id, runner_id, status')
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
        { success: false, error: `Cannot report issue for errand in status: ${errand.status}` },
        { status: 400 }
      );
    }

    const statusMessage = ISSUE_LABELS[issueType] + (notes ? ` — ${notes}` : '');

    // Log to errand_tracking timeline
    await adminSupabase.from('errand_tracking').insert({
      errand_id: errand.id,
      status_update: statusMessage,
      runner_notes: notes || null,
      timestamp: new Date().toISOString(),
    });

    // Notify requester via outbox
    await adminSupabase.from('notification_outbox').insert({
      event_type: `ERRAND_ISSUE_${issueType}`,
      aggregate_type: 'errand',
      aggregate_id: errand.id,
      recipient_user_id: errand.requester_id,
      event_payload: {
        errand_id: errand.id,
        issue_type: issueType,
        notes: notes || null,
        countdown_minutes: issueType === 'RECIPIENT_UNREACHABLE' ? 10 : null,
      },
      idempotency_key: `issue_${errand.id}_${issueType}_${Date.now()}`,
    });
    await dispatchOutboxNow();

    return NextResponse.json({
      success: true,
      issueType,
      message: statusMessage,
      countdownMinutes: issueType === 'RECIPIENT_UNREACHABLE' ? 10 : null,
    });
  } catch (error: any) {
    console.warn('Quick issue exception:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
