'use client';

import { useEffect, useState } from 'react';
import { setWorkerUrl } from 'maplibre-gl';

let workerConfigured = false;
export function configureMapLibreWorker() {
  if (workerConfigured || typeof window === 'undefined') return;
  setWorkerUrl('/maplibre-gl-worker.mjs');
  workerConfigured = true;
}

export interface GeoPoint {
  lat: number;
  lng: number;
}

export const OPENFREEMAP_STYLES = {
  light: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
} as const;

export const UNIUYO_DEFAULT_CENTER: GeoPoint = {
  lat: 5.0398,
  lng: 7.9875,
};

export function getDistanceMeters(a: GeoPoint, b: GeoPoint): number {
  const R = 6371e3;
  const phi1 = (a.lat * Math.PI) / 180;
  const phi2 = (b.lat * Math.PI) / 180;
  const dPhi = ((b.lat - a.lat) * Math.PI) / 180;
  const dLambda = ((b.lng - a.lng) * Math.PI) / 180;
  const sinDPhi = Math.sin(dPhi / 2);
  const sinDLambda = Math.sin(dLambda / 2);
  const h =
    sinDPhi * sinDPhi +
    Math.cos(phi1) * Math.cos(phi2) * sinDLambda * sinDLambda;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return R * c;
}

export function formatDistanceLabel(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatEtaLabel(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '1 min';
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export function formatGpsAge(timestampMs: number | null | undefined, nowMs: number = Date.now()): string {
  if (!timestampMs) return 'Waiting for GPS';
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 10) return 'Live now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

/**
 * React hook subscribing to ErrandRun's data-theme attribute so OpenFreeMap switches
 * seamlessly between Liberty (Day) and Dark (Night) vector styles.
 */
export function useIsDarkTheme(): boolean {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.getAttribute('data-theme') === 'dark';
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => {
      setIsDark(document.documentElement.getAttribute('data-theme') === 'dark');
    };
    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  return isDark;
}
