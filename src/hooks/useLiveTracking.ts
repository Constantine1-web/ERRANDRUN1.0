'use client';

import { useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabaseClient';
import { authFetch } from '@/lib/apiClient';
import { getDistanceMeters, type GeoPoint } from '@/lib/openFreeMap';

export interface LiveLocationPayload extends GeoPoint {
  accuracy?: number;
  timestamp?: number;
}

/**
 * Hook for Customers, Guests, and Tracking Views to subscribe to live runner GPS.
 * Hydrates initial coordinates from server-fetched tracking telemetry and merges
 * both low-latency Supabase Realtime broadcasts and persistent DB inserts.
 */
export function useErrandRadar(
  errandId: string,
  initialPosition?: GeoPoint | null,
  initialUpdatedAt?: number | null,
) {
  const [runnerPosition, setRunnerPosition] = useState<GeoPoint | null>(initialPosition ?? null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(initialUpdatedAt ?? null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [isLive, setIsLive] = useState(false);

  // Hydrate initial persisted position when parent fetch resolves, if no newer live ping arrived
  useEffect(() => {
    if (initialPosition && !runnerPosition) {
      setRunnerPosition(initialPosition);
    }
    if (initialUpdatedAt && !lastUpdatedAt) {
      setLastUpdatedAt(initialUpdatedAt);
    }
  }, [initialPosition?.lat, initialPosition?.lng, initialUpdatedAt, runnerPosition, lastUpdatedAt]);

  useEffect(() => {
    if (!errandId) return;

    const channel = supabase.channel(`errand-tracking-${errandId}`, {
      config: {
        broadcast: { ack: false },
      },
    });

    channel
      .on('broadcast', { event: 'location_update' }, (payload) => {
        const data = payload?.payload as LiveLocationPayload | undefined;
        if (typeof data?.lat === 'number' && typeof data?.lng === 'number') {
          setRunnerPosition({ lat: data.lat, lng: data.lng });
          setLastUpdatedAt(data.timestamp || Date.now());
          if (typeof data.accuracy === 'number') setAccuracyMeters(Math.round(data.accuracy));
          setIsLive(true);
        }
      })
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'errand_tracking',
          filter: `errand_id=eq.${errandId}`,
        },
        (payload) => {
          const row = payload?.new as Record<string, any> | null;
          const loc = row?.current_location;
          if (loc && typeof loc.lat === 'number' && typeof loc.lng === 'number') {
            setRunnerPosition({ lat: loc.lat, lng: loc.lng });
            setLastUpdatedAt(row?.timestamp ? new Date(row.timestamp).getTime() : Date.now());
            setIsLive(true);
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [errandId]);

  return { runnerPosition, lastUpdatedAt, accuracyMeters, isLive };
}

/**
 * Standalone hook for explicit Runner live GPS broadcasting on a single errand.
 * Uses refs (no window globals) and throttled persistent heartbeats to POST /api/tracking.
 */
export function useRunnerGPSBroadcaster(errandId: string, isActive: boolean = true) {
  const [currentPosition, setCurrentPosition] = useState<GeoPoint | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastSavedRef = useRef<{ pos: GeoPoint; at: number } | null>(null);

  useEffect(() => {
    if (!errandId || !isActive) return;

    const channel = supabase.channel(`errand-tracking-${errandId}`, {
      config: { broadcast: { ack: false } },
    });
    channel.subscribe();
    channelRef.current = channel;

    return () => {
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [errandId, isActive]);

  useEffect(() => {
    if (!errandId || !isActive) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }

    const pushPosition = (pos: GeolocationPosition) => {
      const nextPos: GeoPoint = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      };
      const now = Date.now();
      setCurrentPosition(nextPos);
      setLastUpdatedAt(now);
      setError(null);

      channelRef.current?.send({
        type: 'broadcast',
        event: 'location_update',
        payload: {
          lat: nextPos.lat,
          lng: nextPos.lng,
          accuracy: pos.coords.accuracy,
          timestamp: now,
        } satisfies LiveLocationPayload,
      });

      const prev = lastSavedRef.current;
      const movedMeters = prev ? getDistanceMeters(prev.pos, nextPos) : Infinity;
      const elapsedMs = prev ? now - prev.at : Infinity;

      if (elapsedMs >= 20000 || movedMeters >= 30) {
        lastSavedRef.current = { pos: nextPos, at: now };
        authFetch('/api/tracking', {
          method: 'POST',
          body: JSON.stringify({
            errandId,
            statusUpdate: 'GPS location ping',
            currentLocation: nextPos,
          }),
        }).catch(() => {});
      }
    };

    const watchId = navigator.geolocation.watchPosition(
      pushPosition,
      (err) => {
        setError(err.message);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [errandId, isActive]);

  return { currentPosition, error, lastUpdatedAt };
}
