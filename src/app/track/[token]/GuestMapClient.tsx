'use client';

import React from 'react';
import { useErrandRadar } from '@/hooks/useLiveTracking';
import { LiveErrandRadar } from '@/components/maps/LiveErrandRadar';

interface Location {
  lat: number;
  lng: number;
}

interface GuestMapClientProps {
  errandId: string;
  pickup?: Location;
  dropoff?: Location;
  status?: string;
  initialRunnerPos?: Location | null;
  initialUpdatedAt?: number | null;
  pickupLabel?: string;
  dropoffLabel?: string;
}

export function GuestMapClient({
  errandId,
  pickup,
  dropoff,
  status,
  initialRunnerPos,
  initialUpdatedAt,
  pickupLabel,
  dropoffLabel,
}: GuestMapClientProps) {
  const { runnerPosition, lastUpdatedAt } = useErrandRadar(
    errandId,
    initialRunnerPos,
    initialUpdatedAt,
  );

  if (!pickup || !dropoff) return null;

  return (
    <div className="w-full h-[260px] rounded-er-card overflow-hidden mt-6 relative">
      <LiveErrandRadar
        pickup={pickup}
        dropoff={dropoff}
        runnerPosition={runnerPosition || undefined}
        status={status}
        lastUpdatedAt={lastUpdatedAt}
        pickupLabel={pickupLabel}
        dropoffLabel={dropoffLabel}
      />
    </div>
  );
}
