import { NextRequest, NextResponse } from 'next/server';
import { dispatchOutboxNow } from '@/lib/notifications/processOutbox';
import { adminSupabase, requireRunner } from '@/lib/serverAuth';
import { ArriveErrandSchema } from '@/lib/validations';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';

/**
 * POST /api/errands/arrive
 * Explicitly marks a runner's arrival at the customer's drop-off destination.
 * Unlocks the arrival-gated 4-digit verification stage server-side.
 */
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRunner(request);
    if (authCheck.response) return authCheck.response;

    const runnerId = authCheck.auth.user.id;
    const ip = getClientIp(request);
    const rate = checkRateLimit(`arrive:${runnerId || ip}`, 30, 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    const body = await request.json();
    const parsed = ArriveErrandSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Validation failed', details: parsed.error.errors },
        { status: 400 }
      );
    }

    const { errandId, currentLocation, runnerNotes } = parsed.data;

    const { data: errand, error: fetchError } = await adminSupabase
      .from('errands')
      .select('id, requester_id, runner_id, status, title, arrived_at')
      .eq('id', errandId)
      .single();

    if (fetchError || !errand) {
      return NextResponse.json({ success: false, error: 'Errand not found' }, { status: 404 });
    }

    if (errand.runner_id !== runnerId) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: You are not the assigned runner for this errand' },
        { status: 403 }
      );
    }

    if (errand.status === 'arrived' && errand.arrived_at) {
      return NextResponse.json({
        success: true,
        alreadyArrived: true,
        arrivedAt: errand.arrived_at,
        message: 'Arrival already recorded',
      });
    }

    if (!['assigned', 'in_progress'].includes(errand.status)) {
      return NextResponse.json(
        { success: false, error: `Cannot mark arrival from status: ${errand.status}` },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();

    const { data: updated, error: updateError } = await adminSupabase
      .from('errands')
      .update({
        status: 'arrived',
        arrived_at: now,
        updated_at: now,
      })
      .eq('id', errandId)
      .eq('runner_id', runnerId)
      .in('status', ['assigned', 'in_progress'])
      .select('id, status, arrived_at')
      .maybeSingle();

    if (updateError) {
      console.warn('Failed to mark runner arrival:', updateError);
      return NextResponse.json(
        {
          success: false,
          error: updateError.message?.includes('errands_status_check')
            ? 'Database migration required: please apply supabase_migrations/errand_arrival_gate.sql.'
            : 'Could not confirm arrival',
        },
        { status: 500 }
      );
    }

    if (!updated) {
      return NextResponse.json(
        { success: false, error: 'Errand status changed before arrival could be recorded' },
        { status: 409 }
      );
    }

    // Mark PIN reveal eligibility timestamp in errand_pins if present
    await adminSupabase
      .from('errand_pins')
      .update({ revealed_at: now })
      .eq('errand_id', errandId)
      .is('revealed_at', null);

    // Log arrival event on tracking timeline
    await adminSupabase.from('errand_tracking').insert({
      errand_id: errandId,
      status_update: 'Runner has arrived at drop-off destination',
      current_location: currentLocation ? { lat: currentLocation.lat, lng: currentLocation.lng } : null,
      runner_notes: runnerNotes || 'Ready for 4-digit PIN verification',
      timestamp: now,
    });

    // Notify requester via outbox (never leaks PIN in payload)
    await adminSupabase.from('notification_outbox').insert({
      event_type: 'RUNNER_ARRIVED',
      aggregate_type: 'errand',
      aggregate_id: errandId,
      recipient_user_id: errand.requester_id,
      event_payload: {
        errand_id: errandId,
        title: errand.title,
        arrived_at: now,
      },
      idempotency_key: `arrive_${errandId}`,
    });
    await dispatchOutboxNow();

    return NextResponse.json({
      success: true,
      status: updated.status,
      arrivedAt: updated.arrived_at,
      message: 'Arrival confirmed. Verification PIN is now unlocked for handover.',
    });
  } catch (error) {
    console.warn('Arrival confirmation exception:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
