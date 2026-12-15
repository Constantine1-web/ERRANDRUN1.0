'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  Popup,
  type GeoJSONSource,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { LocateFixed } from 'lucide-react';
import {
  configureMapLibreWorker,
  formatDistanceLabel,
  formatEtaLabel,
  formatGpsAge,
  getDistanceMeters,
  OPENFREEMAP_STYLES,
  useIsDarkTheme,
  type GeoPoint,
} from '@/lib/openFreeMap';

export interface LiveErrandRadarInnerProps {
  pickup: GeoPoint;
  dropoff: GeoPoint;
  runnerPosition?: GeoPoint | null;
  status?: string;
  lastUpdatedAt?: number | null;
  pickupLabel?: string;
  dropoffLabel?: string;
}

interface RouteMetrics {
  distanceMeters: number;
  durationSeconds: number;
  coordinates: [number, number][];
}

function createPinElement(kind: 'pickup' | 'dropoff' | 'runner'): HTMLDivElement {
  const el = document.createElement('div');

  if (kind === 'runner') {
    el.style.width = '28px';
    el.style.height = '28px';
    el.style.position = 'relative';
    el.style.display = 'flex';
    el.style.alignItems = 'center';
    el.style.justifyContent = 'center';
    el.innerHTML = `
      <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(42,212,117,0.42);animation:ping 1.6s cubic-bezier(0,0,0.2,1) infinite;"></span>
      <span style="position:relative;width:16px;height:16px;border-radius:9999px;background:#2AD475;border:3px solid #0C1A2B;box-shadow:0 2px 8px rgba(0,0,0,0.4);"></span>
    `;
    el.title = 'Runner Live Location';
    return el;
  }

  const isPickup = kind === 'pickup';
  el.style.display = 'inline-flex';
  el.style.alignItems = 'center';
  el.style.justifyContent = 'center';
  el.style.width = '28px';
  el.style.height = '28px';
  el.style.borderRadius = '9999px';
  el.style.fontWeight = '800';
  el.style.fontSize = '12px';
  el.style.fontFamily = 'var(--font-sans, sans-serif)';
  el.style.boxShadow = '0 3px 10px rgba(0,0,0,0.28)';
  el.style.border = '2px solid #FFFFFF';
  el.style.background = isPickup ? '#2AD475' : '#0C1A2B';
  el.style.color = isPickup ? '#0C1A2B' : '#FFFFFF';
  el.textContent = isPickup ? 'P' : 'D';
  el.title = isPickup ? 'Pickup Location' : 'Drop-off Location';
  return el;
}

const ROUTE_SOURCE_ID = 'er-active-route';
const ROUTE_LAYER_ID = 'er-active-route-line';

export default function LiveErrandRadarInner({
  pickup,
  dropoff,
  runnerPosition,
  status,
  lastUpdatedAt,
  pickupLabel = 'Pickup point',
  dropoffLabel = 'Drop-off destination',
}: LiveErrandRadarInnerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const pickupMarkerRef = useRef<Marker | null>(null);
  const dropoffMarkerRef = useRef<Marker | null>(null);
  const runnerMarkerRef = useRef<Marker | null>(null);

  const isDark = useIsDarkTheme();
  const initialStyleRef = useRef<string>(
    isDark ? OPENFREEMAP_STYLES.dark : OPENFREEMAP_STYLES.light,
  );
  const appliedDarkRef = useRef<boolean>(isDark);
  const hasFittedBoundsRef = useRef<boolean>(false);

  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);
  const routeMetricsRef = useRef<RouteMetrics | null>(null);
  const lastRouteQueryRef = useRef<{
    origin: GeoPoint;
    destination: GeoPoint;
    targetKey: string;
    at: number;
  } | null>(null);

  const [, setAgeTick] = useState(0);
  useEffect(() => {
    if (!lastUpdatedAt) return;
    const t = setInterval(() => setAgeTick((n) => n + 1), 5000);
    return () => clearInterval(t);
  }, [lastUpdatedAt]);

  const applyRouteLayer = useCallback(
    (map: MapLibreMap, coords: [number, number][] | null, dark: boolean) => {
      if (!map || !map.isStyleLoaded()) return;

      const geojson: GeoJSON.FeatureCollection = {
        type: 'FeatureCollection',
        features:
          coords && coords.length >= 2
            ? [
                {
                  type: 'Feature',
                  properties: {},
                  geometry: {
                    type: 'LineString',
                    coordinates: coords,
                  },
                },
              ]
            : [],
      };

      const existing = map.getSource(ROUTE_SOURCE_ID) as GeoJSONSource | undefined;
      if (existing) {
        existing.setData(geojson);
        if (map.getLayer(ROUTE_LAYER_ID)) {
          map.setPaintProperty(ROUTE_LAYER_ID, 'line-color', dark ? '#4BE08D' : '#0B6B39');
        }
        return;
      }

      map.addSource(ROUTE_SOURCE_ID, {
        type: 'geojson',
        data: geojson,
      });

      map.addLayer({
        id: ROUTE_LAYER_ID,
        type: 'line',
        source: ROUTE_SOURCE_ID,
        layout: {
          'line-join': 'round',
          'line-cap': 'round',
        },
        paint: {
          'line-color': dark ? '#4BE08D' : '#0B6B39',
          'line-width': 4,
          'line-opacity': 0.88,
        },
      });
    },
    [],
  );

  const fitMapBounds = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;

    const bounds = new LngLatBounds(
      [pickup.lng, pickup.lat],
      [pickup.lng, pickup.lat],
    );
    bounds.extend([dropoff.lng, dropoff.lat]);
    if (runnerPosition) {
      bounds.extend([runnerPosition.lng, runnerPosition.lat]);
    }
    map.fitBounds(bounds, {
      padding: { top: 64, bottom: 48, left: 48, right: 48 },
      maxZoom: 16.5,
      duration: 500,
    });
  }, [pickup.lat, pickup.lng, dropoff.lat, dropoff.lng, runnerPosition]);

  // Initialize OpenFreeMap MapLibre instance once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    configureMapLibreWorker();

    const map = new MapLibreMap({
      container: containerRef.current,
      style: initialStyleRef.current,
      center: [pickup.lng, pickup.lat],
      zoom: 15,
      attributionControl: false,
    });

    map.addControl(new AttributionControl({ compact: true }), 'bottom-right');

    const pickupEl = createPinElement('pickup');
    const dropoffEl = createPinElement('dropoff');

    pickupMarkerRef.current = new Marker({ element: pickupEl })
      .setLngLat([pickup.lng, pickup.lat])
      .setPopup(new Popup({ offset: 18 }).setText(`Pickup: ${pickupLabel}`))
      .addTo(map);

    dropoffMarkerRef.current = new Marker({ element: dropoffEl })
      .setLngLat([dropoff.lng, dropoff.lat])
      .setPopup(new Popup({ offset: 18 }).setText(`Drop-off: ${dropoffLabel}`))
      .addTo(map);

    map.on('load', () => {
      applyRouteLayer(map, routeMetricsRef.current?.coordinates ?? null, appliedDarkRef.current);
      if (!hasFittedBoundsRef.current) {
        hasFittedBoundsRef.current = true;
        fitMapBounds();
      }
    });

    mapRef.current = map;

    return () => {
      pickupMarkerRef.current?.remove();
      dropoffMarkerRef.current?.remove();
      runnerMarkerRef.current?.remove();
      pickupMarkerRef.current = null;
      dropoffMarkerRef.current = null;
      runnerMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
      hasFittedBoundsRef.current = false;
    };
    // Mount once per component lifecycle; dynamic updates handled via refs/effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch Day (liberty) / Night (dark) vector style cleanly on theme change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || appliedDarkRef.current === isDark) return;
    appliedDarkRef.current = isDark;
    const nextStyle = isDark ? OPENFREEMAP_STYLES.dark : OPENFREEMAP_STYLES.light;
    map.setStyle(nextStyle);
    map.once('style.load', () => {
      applyRouteLayer(map, routeMetricsRef.current?.coordinates ?? null, isDark);
    });
  }, [isDark, applyRouteLayer]);

  // Sync pickup / dropoff markers if props change
  useEffect(() => {
    pickupMarkerRef.current?.setLngLat([pickup.lng, pickup.lat]);
    dropoffMarkerRef.current?.setLngLat([dropoff.lng, dropoff.lat]);
  }, [pickup.lat, pickup.lng, dropoff.lat, dropoff.lng]);

  // Update Runner marker smoothly without resetting camera
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!runnerPosition) {
      runnerMarkerRef.current?.remove();
      runnerMarkerRef.current = null;
      return;
    }

    if (!runnerMarkerRef.current) {
      const el = createPinElement('runner');
      runnerMarkerRef.current = new Marker({ element: el })
        .setLngLat([runnerPosition.lng, runnerPosition.lat])
        .setPopup(new Popup({ offset: 14 }).setText('Runner Live GPS'))
        .addTo(map);
      // Include newly discovered Runner pin in viewport once
      fitMapBounds();
    } else {
      runnerMarkerRef.current.setLngLat([runnerPosition.lng, runnerPosition.lat]);
    }
  }, [runnerPosition, fitMapBounds]);

  // Compute campus walking route & ETA via /api/maps/route (throttled)
  useEffect(() => {
    const routeOrigin: GeoPoint = runnerPosition ?? pickup;
    const routeDestination: GeoPoint =
      runnerPosition && status === 'assigned' ? pickup : dropoff;
    const targetKey = `${status || 'default'}:${routeDestination.lat.toFixed(4)},${routeDestination.lng.toFixed(4)}`;

    const prev = lastRouteQueryRef.current;
    const now = Date.now();
    const moved = prev ? getDistanceMeters(prev.origin, routeOrigin) : Infinity;
    const elapsed = prev ? now - prev.at : Infinity;

    const shouldFetch =
      !prev ||
      prev.targetKey !== targetKey ||
      (moved >= 40 && elapsed >= 25000);

    if (!shouldFetch) return;

    lastRouteQueryRef.current = {
      origin: routeOrigin,
      destination: routeDestination,
      targetKey,
      at: now,
    };

    let cancelled = false;
    fetch('/api/maps/route', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origin: routeOrigin,
        destination: routeDestination,
        profile: 'foot',
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.success || !Array.isArray(data.coordinates)) return;
        const nextMetrics: RouteMetrics = {
          distanceMeters: Number(data.distanceMeters || 0),
          durationSeconds: Number(data.durationSeconds || 60),
          coordinates: data.coordinates,
        };
        routeMetricsRef.current = nextMetrics;
        setRouteMetrics(nextMetrics);
        if (mapRef.current) {
          applyRouteLayer(mapRef.current, nextMetrics.coordinates, appliedDarkRef.current);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [
    pickup.lat,
    pickup.lng,
    dropoff.lat,
    dropoff.lng,
    runnerPosition?.lat,
    runnerPosition?.lng,
    status,
    applyRouteLayer,
  ]);

  const directDist = getDistanceMeters(
    runnerPosition ?? pickup,
    runnerPosition && status === 'assigned' ? pickup : dropoff,
  );
  const displayDist = routeMetrics?.distanceMeters ?? Math.round(directDist);
  const displayEtaSec =
    routeMetrics?.durationSeconds ?? Math.max(60, Math.round(directDist / 1.35));

  return (
    <div className="w-full h-full min-h-[260px] rounded-er-card overflow-hidden border border-er-border bg-er-map shadow-[var(--shadow-card)] relative z-0">
      <div ref={containerRef} className="w-full h-full min-h-[260px]" />

      {/* Top HUD Overlay: Live ETA + Distance */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-2 z-10">
        <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-[var(--surface-raised)]/95 backdrop-blur-md border border-er-border px-3 py-1.5 shadow-sm text-xs">
          <span className="font-bold text-er-text font-mono">
            ~{formatEtaLabel(displayEtaSec)}
          </span>
          <span className="text-er-muted">·</span>
          <span className="text-er-muted font-mono">
            {formatDistanceLabel(displayDist)}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {runnerPosition ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-raised)]/95 backdrop-blur-md border border-er-border px-2.5 py-1.5 text-[11px] font-semibold text-er-green-text shadow-sm">
              <span className="w-2 h-2 rounded-full bg-er-green animate-pulse" aria-hidden="true" />
              {formatGpsAge(lastUpdatedAt)}
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-[var(--surface-raised)]/95 backdrop-blur-md border border-er-border px-2.5 py-1.5 text-[11px] font-medium text-er-muted shadow-sm">
              Awaiting GPS
            </span>
          )}

          <button
            type="button"
            onClick={fitMapBounds}
            aria-label="Recenter map on route"
            title="Recenter map"
            className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-full bg-[var(--surface-raised)]/95 backdrop-blur-md border border-er-border text-er-text hover:bg-er-surface-hover shadow-sm transition-colors"
          >
            <LocateFixed className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Bottom-left Legend Pill */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden sm:inline-flex items-center gap-3 rounded-full bg-[var(--surface-raised)]/95 backdrop-blur-md border border-er-border px-3 py-1 text-[11px] text-er-muted shadow-sm">
        <span className="inline-flex items-center gap-1 font-semibold text-er-text">
          <span className="w-2.5 h-2.5 rounded-full bg-[#2AD475] border border-white" />
          Pickup
        </span>
        <span className="inline-flex items-center gap-1 font-semibold text-er-text">
          <span className="w-2.5 h-2.5 rounded-full bg-[#0C1A2B] border border-white" />
          Drop-off
        </span>
      </div>
    </div>
  );
}
