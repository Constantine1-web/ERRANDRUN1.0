import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAuth } from '@/lib/serverAuth';
import {
  RECEIPT_BUCKET,
  resolveSignedStorageUrl,
  VERIFICATION_BUCKET,
} from '@/lib/storageUrls';

const SAFE_ERRAND_SELECT =
  'id, requester_id, runner_id, category, title, description, pickup_location, delivery_location, pickup_coordinates, delivery_coordinates, base_fee, distance_surcharge, queue_complexity_fee, weather_surge, urgency_multiplier, total_fee, platform_fee, runner_amount, item_budget, actual_item_cost, receipt_photo_url, status, priority, dropoff_photo_url, pickup_photo_url, estimated_completion_time, actual_completion_time, arrived_at, pin_used_at, notes, created_at, updated_at';

/**
 * GET /api/errands/[id]
 * Authorized errand detail endpoint.
 * Enforces arrival-gated release of delivery_pin exclusively to the errand's requester
 * when status === 'arrived', arrived_at is set, and the code has not been used.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireAuth(request);
    if (authCheck.response) return authCheck.response;

    const callerId = authCheck.auth.user.id;
    const isAdmin = authCheck.auth.profile?.role === 'admin';
    const { id: errandId } = await context.params;

    if (!errandId) {
      return NextResponse.json({ success: false, error: 'Errand ID required' }, { status: 400 });
    }

    const { data: errand, error } = await adminSupabase
      .from('errands')
      .select(SAFE_ERRAND_SELECT)
      .eq('id', errandId)
      .maybeSingle();

    if (error || !errand) {
      return NextResponse.json({ success: false, error: 'Errand not found' }, { status: 404 });
    }

    const isRequester = errand.requester_id === callerId;
    const isAssignedRunner = errand.runner_id === callerId;

    if (!isRequester && !isAssignedRunner && !isAdmin) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    // Fetch assigned runner public profile (resolving verified private selfie via signed URL)
    let runner = null;
    if (errand.runner_id) {
      const { data: runnerData } = await adminSupabase
        .from('profiles')
        .select('id, full_name, student_id, phone_number, rating, total_errands, avatar_url, verification_status')
        .eq('id', errand.runner_id)
        .maybeSingle();
      if (runnerData) {
        let rawAvatar = runnerData.avatar_url || null;
        if (!rawAvatar && runnerData.verification_status === 'verified') {
          const { data: appRow } = await adminSupabase
            .from('runner_apps')
            .select('face_verification_url')
            .eq('user_id', errand.runner_id)
            .eq('status', 'approved')
            .maybeSingle();
          if (appRow?.face_verification_url) {
            rawAvatar = appRow.face_verification_url;
          }
        }
        const signedAvatar = await resolveSignedStorageUrl(VERIFICATION_BUCKET, rawAvatar, 3600);
        runner = {
          ...runnerData,
          avatar_url: signedAvatar,
        };
      }
    }

    const signedReceiptUrl = await resolveSignedStorageUrl(
      RECEIPT_BUCKET,
      errand.receipt_photo_url,
      3600,
    );

    // Fetch tracking timeline updates
    const { data: tracking } = await adminSupabase
      .from('errand_tracking')
      .select('id, errand_id, status_update, current_location, runner_notes, timestamp')
      .eq('errand_id', errandId)
      .order('timestamp', { ascending: false });

    // Strict server-side PIN gate:
    // ONLY expose delivery_pin to the requester once runner arrival is recorded
    // and the PIN has not already been redeemed. Never expose before arrival or to runners.
    let deliveryPin: string | null = null;
    const pinEligible =
      isRequester &&
      errand.status === 'arrived' &&
      Boolean(errand.arrived_at) &&
      !errand.pin_used_at;

    if (pinEligible) {
      const { data: pinRow } = await adminSupabase
        .from('errand_pins')
        .select('pin_code, used_at')
        .eq('errand_id', errandId)
        .maybeSingle();

      if (pinRow && !pinRow.used_at) {
        deliveryPin = pinRow.pin_code;
      }
    }

    return NextResponse.json({
      success: true,
      errand: {
        ...errand,
        receipt_photo_url: signedReceiptUrl,
        ...(deliveryPin ? { delivery_pin: deliveryPin } : {}),
      },
      runner,
      tracking: tracking || [],
      pinUnlocked: Boolean(deliveryPin),
    });
  } catch (err) {
    console.warn('Fetch errand detail error:', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
