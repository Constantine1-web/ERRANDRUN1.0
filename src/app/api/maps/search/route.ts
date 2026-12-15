import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';

/**
 * GET /api/maps/search?q=...
 * Free OpenStreetMap Photon geocoding biased toward UniUyo / Uyo, Nigeria.
 */
export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const rate = checkRateLimit(`maps-search:${ip}`, 60, 60 * 1000);
  if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

  const q = request.nextUrl.searchParams.get('q')?.trim() || '';
  if (q.length < 2 || q.length > 120) {
    return NextResponse.json({ success: true, results: [] });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);

  try {
    // Biased + bounded around Uyo / UniUyo, Akwa Ibom, Nigeria (minLon,minLat,maxLon,maxLat)
    const photonUrl = new URL('https://photon.komoot.io/api/');
    photonUrl.searchParams.set('q', q);
    photonUrl.searchParams.set('lat', '5.0398');
    photonUrl.searchParams.set('lon', '7.9875');
    photonUrl.searchParams.set('bbox', '7.75,4.85,8.15,5.20');
    photonUrl.searchParams.set('limit', '6');
    photonUrl.searchParams.set('lang', 'en');

    const res = await fetch(photonUrl.toString(), {
      signal: controller.signal,
      headers: { 'User-Agent': 'ErrandRun-Campus-Logistics/1.0' },
      cache: 'no-store',
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return NextResponse.json({ success: true, results: [] });
    }

    const data = await res.json();
    const features = Array.isArray(data?.features) ? data.features : [];

    const results = features
      .map((f: any, idx: number) => {
        const coords = f?.geometry?.coordinates;
        const props = f?.properties || {};
        if (!Array.isArray(coords) || coords.length < 2) return null;
        const lng = Number(coords[0]);
        const lat = Number(coords[1]);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

        const name = props.name || props.street || props.district || props.city || q;
        const subtitleParts = [props.street, props.district, props.city || 'Uyo', props.state]
          .filter(Boolean)
          .filter((v: string, i: number, arr: string[]) => v !== name && arr.indexOf(v) === i);

        return {
          id: `osm-${props.osm_id || idx}-${lat.toFixed(4)}`,
          name: String(name),
          subtitle: subtitleParts.join(', ') || 'Uyo, Akwa Ibom',
          lat,
          lng,
        };
      })
      .filter(Boolean);

    return NextResponse.json({ success: true, results });
  } catch {
    clearTimeout(timeout);
    return NextResponse.json({ success: true, results: [] });
  }
}
