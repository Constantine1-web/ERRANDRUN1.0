import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { CoordinatesSchema } from '@/lib/validations';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';

const RouteRequestSchema = z.object({
  origin: CoordinatesSchema,
  destination: CoordinatesSchema,
  profile: z.enum(['foot', 'driving']).optional().default('foot'),
});

function haversineMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371e3;
  const p1 = (a.lat * Math.PI) / 180;
  const p2 = (b.lat * Math.PI) / 180;
  const dp = ((b.lat - a.lat) * Math.PI) / 180;
  const dl = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

/**
 * POST /api/maps/route
 * Computes a campus walking or driving route via free OpenStreetMap OSRM,
 * falling back cleanly to a straight-line walking estimate if upstream is slow.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rate = checkRateLimit(`maps-route:${ip}`, 90, 60 * 1000);
  if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

  try {
    const body = await request.json();
    const parsed = RouteRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid route coordinates' },
        { status: 400 },
      );
    }

    const { origin, destination, profile } = parsed.data;
    const directMeters = haversineMeters(origin, destination);

    // Avoid redundant external calls when origin & destination are nearly identical
    if (directMeters < 15) {
      return NextResponse.json({
        success: true,
        source: 'estimate',
        distanceMeters: Math.round(directMeters),
        durationSeconds: 30,
        coordinates: [
          [origin.lng, origin.lat],
          [destination.lng, destination.lat],
        ],
      });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);

    try {
      const url = `https://router.project-osrm.org/route/v1/${profile}/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'ErrandRun-Campus-Logistics/1.0' },
        cache: 'no-store',
      });
      clearTimeout(timeout);

      if (res.ok) {
        const data = await res.json();
        const route = data?.routes?.[0];
        const coords = route?.geometry?.coordinates;
        if (Array.isArray(coords) && coords.length >= 2) {
          // OSRM public 'car' server sometimes runs for 'foot' too, so normalize walking ETA gently if absurdly fast
          const dist = Math.round(Number(route.distance || directMeters));
          const rawDuration = Math.round(Number(route.duration || dist / 1.35));
          const normalizedDuration =
            profile === 'foot'
              ? Math.max(rawDuration, Math.round(dist / 1.4))
              : rawDuration;

          return NextResponse.json({
            success: true,
            source: 'osrm',
            distanceMeters: dist,
            durationSeconds: normalizedDuration,
            coordinates: coords as [number, number][],
          });
        }
      }
    } catch {
      clearTimeout(timeout);
    }

    // Graceful campus walking fallback (~1.35 m/s ≈ 4.8 km/h)
    const fallbackDist = Math.round(directMeters * 1.15);
    const fallbackSeconds = Math.max(60, Math.round(fallbackDist / 1.35));

    return NextResponse.json({
      success: true,
      source: 'estimate',
      distanceMeters: fallbackDist,
      durationSeconds: fallbackSeconds,
      coordinates: [
        [origin.lng, origin.lat],
        [destination.lng, destination.lat],
      ],
    });
  } catch (err) {
    console.warn('Route proxy error:', err);
    return NextResponse.json({ success: false, error: 'Route lookup failed' }, { status: 500 });
  }
}
