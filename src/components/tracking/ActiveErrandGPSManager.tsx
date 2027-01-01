'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { Navigation, Radio } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { authFetch } from '@/lib/apiClient';
import { useAppStore } from '@/lib/store';
import { formatGpsAge, getDistanceMeters, type GeoPoint } from '@/lib/openFreeMap';
import { ErBanner, ErButton } from '@/components/er';

export type RunnerGpsStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'unsupported';

interface ActiveErrandSummary {
  id: string;
  title: string;
  status: string;
}

interface ActiveRunnerGPSContextValue {
  activeErrands: ActiveErrandSummary[];
  currentPosition: GeoPoint | null;
  accuracyMeters: number | null;
  gpsStatus: RunnerGpsStatus;
  gpsError: string | null;
  lastPingAt: number | null;
  retryGPS: () => void;
  refreshActiveErrands: () => Promise<void>;
}

const ActiveRunnerGPSContext = createContext<ActiveRunnerGPSContextValue>({
  activeErrands: [],
  currentPosition: null,
  accuracyMeters: null,
  gpsStatus: 'idle',
  gpsError: null,
  lastPingAt: null,
  retryGPS: () => {},
  refreshActiveErrands: async () => {},
});

export function useActiveRunnerGPS() {
  return useContext(ActiveRunnerGPSContext);
}

/**
 * Dashboard-wide mandatory Runner GPS broadcaster.
 * Automatically activates continuous GPS broadcasting + Wake Lock whenever a verified Runner
 * has any active errand (assigned | in_progress | arrived), and stops cleanly once finished.
 */
export function ActiveErrandGPSManager({ children }: { children: React.ReactNode }) {
  const user = useAppStore((s) => s.user);
  const isRunnerCapable = user?.role === 'runner' || user?.role === 'admin';

  const [activeErrands, setActiveErrands] = useState<ActiveErrandSummary[]>([]);
  const [currentPosition, setCurrentPosition] = useState<GeoPoint | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState<RunnerGpsStatus>('idle');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [lastPingAt, setLastPingAt] = useState<number | null>(null);
  const [restartTick, setRestartTick] = useState(0);

  const channelsRef = useRef<Map<string, RealtimeChannel>>(new Map());
  const lastPersistedRef = useRef<Map<string, { pos: GeoPoint; at: number }>>(new Map());
  const wakeLockRef = useRef<any>(null);

  const loadActiveErrands = useCallback(async () => {
    if (!user?.id || !isRunnerCapable) {
      setActiveErrands([]);
      return;
    }

    const { data, error } = await supabase
      .from('errands')
      .select('id, title, status')
      .eq('runner_id', user.id)
      .in('status', ['assigned', 'in_progress', 'arrived']);

    if (!error && Array.isArray(data)) {
      setActiveErrands(
        data.map((row) => ({
          id: String(row.id),
          title: String(row.title || 'Active errand'),
          status: String(row.status),
        })),
      );
    }
  }, [user?.id, isRunnerCapable]);

  // Initial load + realtime listener on runner's assigned errands
  useEffect(() => {
    if (!user?.id || !isRunnerCapable) {
      setActiveErrands([]);
      return;
    }

    loadActiveErrands();

    const channel = supabase
      .channel(`runner_active_gps_errands_${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'errands', filter: `runner_id=eq.${user.id}` },
        () => {
          loadActiveErrands();
        },
      )
      .subscribe();

    const onRefresh = () => {
      loadActiveErrands();
    };
    window.addEventListener('er-active-errands-refresh', onRefresh);

    return () => {
      window.removeEventListener('er-active-errands-refresh', onRefresh);
      supabase.removeChannel(channel);
    };
  }, [user?.id, isRunnerCapable, loadActiveErrands]);

  const activeIdsKey = useMemo(
    () => activeErrands.map((e) => e.id).sort().join(','),
    [activeErrands],
  );

  // Sync per-errand Realtime broadcast channels
  useEffect(() => {
    const map = channelsRef.current;
    const desiredIds = new Set(activeIdsKey ? activeIdsKey.split(',') : []);

    // Clean up channels for errands that finished/cancelled
    for (const [errandId, ch] of map.entries()) {
      if (!desiredIds.has(errandId)) {
        supabase.removeChannel(ch);
        map.delete(errandId);
        lastPersistedRef.current.delete(errandId);
      }
    }

    // Create channels for newly accepted active errands
    for (const errandId of desiredIds) {
      if (!map.has(errandId)) {
        const ch = supabase.channel(`errand-tracking-${errandId}`, {
          config: { broadcast: { ack: false } },
        });
        ch.subscribe();
        map.set(errandId, ch);
      }
    }
  }, [activeIdsKey]);

  // Tear down all channels on unmount
  useEffect(() => {
    return () => {
      for (const ch of channelsRef.current.values()) {
        supabase.removeChannel(ch);
      }
      channelsRef.current.clear();
    };
  }, []);

  // Mandatory continuous GPS watch + Wake Lock while any errand is active
  useEffect(() => {
    if (!activeIdsKey) {
      setGpsStatus('idle');
      setGpsError(null);
      if (wakeLockRef.current) {
        wakeLockRef.current.release?.().catch(() => {});
        wakeLockRef.current = null;
      }
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('unsupported');
      setGpsError('Your device browser does not support GPS location sharing.');
      return;
    }

    let cancelled = false;
    setGpsStatus('requesting');

    const broadcastAndPersist = (position: GeolocationPosition, forceDbPersist = false) => {
      if (cancelled) return;
      const nextPos: GeoPoint = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      };
      const now = Date.now();
      setCurrentPosition(nextPos);
      setAccuracyMeters(
        typeof position.coords.accuracy === 'number' ? Math.round(position.coords.accuracy) : null,
      );
      setLastPingAt(now);
      setGpsStatus('active');
      setGpsError(null);

      for (const [errandId, ch] of channelsRef.current.entries()) {
        ch.send({
          type: 'broadcast',
          event: 'location_update',
          payload: {
            lat: nextPos.lat,
            lng: nextPos.lng,
            accuracy: position.coords.accuracy,
            timestamp: now,
          },
        });

        const prev = lastPersistedRef.current.get(errandId);
        const movedMeters = prev ? getDistanceMeters(prev.pos, nextPos) : Infinity;
        const elapsedMs = prev ? now - prev.at : Infinity;

        if (forceDbPersist || elapsedMs >= 20000 || movedMeters >= 30) {
          lastPersistedRef.current.set(errandId, { pos: nextPos, at: now });
          authFetch('/api/tracking', {
            method: 'POST',
            body: JSON.stringify({
              errandId,
              statusUpdate: 'GPS location ping',
              currentLocation: nextPos,
            }),
          }).catch(() => {});
        }
      }
    };

    const handleGeoError = (err: GeolocationPositionError) => {
      if (cancelled) return;
      if (err.code === err.PERMISSION_DENIED) {
        setGpsStatus('denied');
        setGpsError('Location access is blocked. Enable GPS permissions so the client can track your live delivery.');
      } else {
        setGpsStatus('denied');
        setGpsError(err.message || 'Unable to acquire GPS signal. Please move to an open area and retry.');
      }
    };

    // Acquire immediate initial fix
    navigator.geolocation.getCurrentPosition(
      (pos) => broadcastAndPersist(pos, true),
      handleGeoError,
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
    );

    // Continuous watchPosition
    const watchId = navigator.geolocation.watchPosition(
      (pos) => broadcastAndPersist(pos, false),
      handleGeoError,
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
    );

    // Request Screen Wake Lock so mobile phones keep transmitting during campus walk
    const acquireWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && document.visibilityState === 'visible') {
          wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
        }
      } catch {
        // Wake Lock is progressive enhancement; ignore if denied or unsupported
      }
    };
    acquireWakeLock();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        acquireWakeLock();
        navigator.geolocation.getCurrentPosition(
          (pos) => broadcastAndPersist(pos, true),
          () => {},
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
        );
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Periodic heartbeat keeps customer radar live even while Runner stands still in a queue
    const heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      navigator.geolocation.getCurrentPosition(
        (pos) => broadcastAndPersist(pos, false),
        () => {},
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 },
      );
    }, 30000);

    return () => {
      cancelled = true;
      window.clearInterval(heartbeatTimer);
      navigator.geolocation.clearWatch(watchId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (wakeLockRef.current) {
        wakeLockRef.current.release?.().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [activeIdsKey, restartTick]);

  const retryGPS = useCallback(() => {
    setRestartTick((n) => n + 1);
  }, []);

  const contextValue = useMemo<ActiveRunnerGPSContextValue>(
    () => ({
      activeErrands,
      currentPosition,
      accuracyMeters,
      gpsStatus,
      gpsError,
      lastPingAt,
      retryGPS,
      refreshActiveErrands: loadActiveErrands,
    }),
    [activeErrands, currentPosition, accuracyMeters, gpsStatus, gpsError, lastPingAt, retryGPS, loadActiveErrands],
  );

  const hasActive = activeErrands.length > 0;
  const needsGpsAction = hasActive && (gpsStatus === 'denied' || gpsStatus === 'unsupported');

  return (
    <ActiveRunnerGPSContext.Provider value={contextValue}>
      {needsGpsAction && (
        <div className="mb-5">
          <ErBanner variant="danger" className="flex flex-wrap items-center justify-between gap-3">
            <span>
              <strong>Live GPS required:</strong> You have {activeErrands.length} active errand
              {activeErrands.length > 1 ? 's' : ''}. {gpsError}
            </span>
            {gpsStatus === 'denied' && (
              <ErButton type="button" variant="danger" size="sm" onClick={retryGPS}>
                Enable GPS
              </ErButton>
            )}
          </ErBanner>
        </div>
      )}

      {hasActive && gpsStatus === 'active' && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-er-card border border-[var(--accent)]/40 bg-er-green-soft px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-er-green opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-er-green" />
            </span>
            <Radio className="w-3.5 h-3.5 text-er-green-text shrink-0" aria-hidden="true" />
            <span className="font-semibold text-er-green-text truncate">
              Live GPS active for {activeErrands.length} errand{activeErrands.length > 1 ? 's' : ''}
            </span>
          </div>
          <span className="font-mono text-[11px] text-er-green-text/90 flex items-center gap-1.5 shrink-0">
            <Navigation className="w-3 h-3" aria-hidden="true" />
            {formatGpsAge(lastPingAt)}
            {accuracyMeters ? ` · ±${accuracyMeters}m` : ''}
          </span>
        </div>
      )}

      {children}
    </ActiveRunnerGPSContext.Provider>
  );
}
