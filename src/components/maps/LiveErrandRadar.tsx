'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import { ErSkeleton } from '@/components/er';
import type { LiveErrandRadarInnerProps } from './LiveErrandRadarInner';

// Dynamically import the map to avoid SSR "window is not defined" errors
const LiveErrandRadarInner = dynamic(
  () => import('./LiveErrandRadarInner'),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-label="Loading live campus map"
        className="w-full h-full min-h-[260px] rounded-er-card overflow-hidden border border-er-border bg-er-surface p-4 flex flex-col justify-between"
      >
        <div className="flex items-center justify-between">
          <ErSkeleton className="h-4 w-32" />
          <ErSkeleton className="h-6 w-20 rounded-er-badge" />
        </div>
        <ErSkeleton className="h-40 w-full rounded-er-control my-3" />
        <div className="flex items-center gap-3">
          <ErSkeleton className="h-3.5 w-28" />
          <ErSkeleton className="h-3.5 w-24" />
        </div>
      </div>
    ),
  }
);

export function LiveErrandRadar(props: LiveErrandRadarInnerProps) {
  return <LiveErrandRadarInner {...props} />;
}
