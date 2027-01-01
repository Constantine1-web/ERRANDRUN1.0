import { NextRequest, NextResponse } from 'next/server';
import { dispatchOutboxNow } from '@/lib/notifications/processOutbox';
import { adminSupabase, requireAuth } from '@/lib/serverAuth';
import { calculateDistance } from '@/utils/pricing';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';
import { z } from 'zod';

const DispatchSchema = z.object({
  errandId: z.string().uuid('Invalid errand ID format'),
});

/**
 * Proximity Auto-Dispatch:
 * Ranks online runners by Haversine distance to the errand's pickup_coordinates
 * and dispatches a timed 45-second offer to the closest available runner.
 */
export async function POST(req: NextRequest) {
  try {
    const authCheck = await requireAuth(req);
    if (authCheck.response) return authCheck.response;

    const callerId = authCheck.auth.user.id;
    const isAdmin = authCheck.auth.profile?.role === 'admin';

    const ip = getClientIp(req);
    const rate = checkRateLimit(`dispatch:${ip}`, 20, 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    const body = await req.json();
    const parseResult = DispatchSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid dispatch request', details: parseResult.error.errors },
        { status: 400 }
      );
    }

    const { errandId } = parseResult.data;

    const { data: errand, error: errandError } = await adminSupabase
      .from('errands')
      .select('id, requester_id, status, pickup_location, pickup_coordinates, total_fee')
      .eq('id', errandId)
      .single();

    if (errandError || !errand) {
      return NextResponse.json({ success: false, error: 'Errand not found' }, { status: 404 });
    }

    if (errand.requester_id !== callerId && !isAdmin) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    if (errand.status !== 'unassigned') {
      return NextResponse.json(
        { success: false, error: `Errand is already ${errand.status}` },
        { status: 409 }
      );
    }

    // Fetch online runners with recent coordinates
    const { data: runners } = await adminSupabase
      .from('profiles')
      .select('id, full_name, current_lat, current_lng')
      .eq('role', 'runner')
      .neq('id', errand.requester_id)
      .limit(50);

    const pickupLat = errand.pickup_coordinates?.lat;
    const pickupLng = errand.pickup_coordinates?.lng;

    const ranked = (runners || [])
      .map((r: any) => {
        const hasCoords = typeof r.current_lat === 'number' && typeof r.current_lng === 'number' && pickupLat && pickupLng;
        const distanceKm = hasCoords
          ? calculateDistance(r.current_lat, r.current_lng, pickupLat, pickupLng)
          : 999;
        return {
          runnerId: r.id,
          fullName: r.full_name,
          distanceKm: Math.round(distanceKm * 100) / 100,
        };
      })
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 3);

    const topRunner = ranked[0] || null;
    const expiresAt = new Date(Date.now() + 45 * 1000).toISOString();

    if (topRunner) {
      await adminSupabase.from('notification_outbox').insert({
        event_type: 'DISPATCH_OFFER',
        aggregate_type: 'errand',
        aggregate_id: errand.id,
        recipient_user_id: topRunner.runnerId,
        event_payload: {
          errand_id: errand.id,
          pickup_location: errand.pickup_location,
          total_fee: errand.total_fee,
          distance_km: topRunner.distanceKm,
          expires_at: expiresAt,
        },
        idempotency_key: `dispatch_${errand.id}_${topRunner.runnerId}`,
      });
      await dispatchOutboxNow();
    }

    return NextResponse.json({
      success: true,
      dispatchedTo: topRunner,
      candidates: ranked,
      offerExpiresAt: expiresAt,
    });
  } catch (error: any) {
    console.warn('Dispatch error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
