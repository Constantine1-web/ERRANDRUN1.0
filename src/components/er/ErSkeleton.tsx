import React from 'react';
import { ErCard } from './ErCard';

interface ErSkeletonProps {
  className?: string;
}

export function ErSkeleton({ className = '' }: ErSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`er-skeleton rounded-[8px] ${className}`}
    />
  );
}

export function ErSkeletonListRows({
  rows = 4,
  showAction = true,
  showBadge = true,
}: {
  rows?: number;
  showAction?: boolean;
  showBadge?: boolean;
}) {
  return (
    <div role="status" aria-label="Loading content" className="divide-y divide-er-divider">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4 first:pt-1 last:pb-1"
        >
          <div className="space-y-2 flex-1 min-w-0">
            <ErSkeleton className="h-4 w-48 max-w-[70%]" />
            <ErSkeleton className="h-3 w-72 max-w-[90%]" />
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {showBadge && <ErSkeleton className="h-6 w-20 rounded-er-badge" />}
            <ErSkeleton className="h-4 w-16" />
            {showAction && <ErSkeleton className="h-10 w-24 rounded-er-control" />}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ErSkeletonKpiGrid({ count = 4 }: { count?: 3 | 4 }) {
  return (
    <div
      role="status"
      aria-label="Loading metrics"
      className={`grid grid-cols-1 sm:grid-cols-2 ${count === 4 ? 'lg:grid-cols-4' : 'md:grid-cols-3'} gap-4`}
    >
      {Array.from({ length: count }).map((_, i) => (
        <ErCard key={i} padding="md" className="space-y-3">
          <ErSkeleton className="h-3 w-24" />
          <ErSkeleton className="h-8 w-32" />
        </ErCard>
      ))}
    </div>
  );
}

export function ErSkeletonDashboardHome() {
  return (
    <div role="status" aria-label="Loading dashboard" className="space-y-6">
      {/* Greeting + Balance Card */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2.5">
          <ErSkeleton className="h-10 w-72 max-w-full" />
          <ErSkeleton className="h-4 w-48" />
        </div>
        <ErCard padding="md" className="w-full lg:w-[300px] flex items-center justify-between gap-4">
          <div className="space-y-2">
            <ErSkeleton className="h-3 w-20" />
            <ErSkeleton className="h-8 w-28" />
          </div>
          <ErSkeleton className="h-10 w-20 rounded-er-control" />
        </ErCard>
      </div>

      {/* Search bar */}
      <ErSkeleton className="h-12 w-full rounded-er-control" />

      {/* 6 Service Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <ErCard key={i} padding="md" className="h-[74px] flex items-center">
            <ErSkeleton className="h-4 w-20" />
          </ErCard>
        ))}
      </div>

      {/* Active Errand + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <ErCard padding="lg" className="lg:col-span-7 space-y-4">
          <div className="flex justify-between items-center">
            <ErSkeleton className="h-5 w-36" />
            <ErSkeleton className="h-4 w-20" />
          </div>
          <div className="flex items-start gap-4">
            <ErSkeleton className="w-16 h-16 rounded-er-card shrink-0" />
            <div className="flex-1 space-y-2.5">
              <ErSkeleton className="h-5 w-44" />
              <ErSkeleton className="h-3.5 w-60 max-w-full" />
              <ErSkeleton className="h-2 w-full rounded-full" />
              <ErSkeleton className="h-3.5 w-32" />
            </div>
          </div>
        </ErCard>

        <ErCard padding="lg" className="lg:col-span-5 space-y-4">
          <ErSkeleton className="h-5 w-32" />
          <ErSkeletonListRows rows={3} showAction={false} showBadge={false} />
        </ErCard>
      </div>
    </div>
  );
}

export function ErSkeletonDetailPage() {
  return (
    <div role="status" aria-label="Loading details" className="space-y-6">
      <div className="space-y-2">
        <ErSkeleton className="h-3.5 w-36" />
        <ErSkeleton className="h-10 w-64 max-w-full" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <ErCard padding="lg" className="lg:col-span-7 space-y-5">
          <ErSkeleton className="h-5 w-40" />
          <ErSkeleton className="h-44 w-full rounded-er-control" />
          <div className="space-y-3">
            <ErSkeleton className="h-4 w-full" />
            <ErSkeleton className="h-4 w-5/6" />
            <ErSkeleton className="h-4 w-2/3" />
          </div>
        </ErCard>
        <ErCard padding="lg" className="lg:col-span-5 space-y-4">
          <ErSkeleton className="h-5 w-36" />
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex justify-between gap-4">
                <ErSkeleton className="h-4 w-28" />
                <ErSkeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
          <ErSkeleton className="h-11 w-full rounded-er-control mt-2" />
        </ErCard>
      </div>
    </div>
  );
}

export function ErSkeletonChat() {
  return (
    <div role="status" aria-label="Loading messages" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <ErCard padding="md" className="lg:col-span-4 space-y-3">
        <ErSkeleton className="h-5 w-28" />
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="py-3 border-b border-er-divider last:border-b-0 space-y-2">
            <ErSkeleton className="h-4 w-36" />
            <ErSkeleton className="h-3 w-48 max-w-full" />
          </div>
        ))}
      </ErCard>
      <ErCard padding="lg" className="lg:col-span-8 space-y-4 min-h-[340px] flex flex-col justify-between">
        <div className="space-y-3">
          <ErSkeleton className="h-5 w-44" />
          <ErSkeleton className="h-12 w-3/4 rounded-er-card" />
          <ErSkeleton className="h-12 w-2/3 rounded-er-card ml-auto" />
          <ErSkeleton className="h-12 w-1/2 rounded-er-card" />
        </div>
        <div className="flex gap-2">
          <ErSkeleton className="h-11 flex-1 rounded-er-control" />
          <ErSkeleton className="h-11 w-20 rounded-er-control" />
        </div>
      </ErCard>
    </div>
  );
}

export function ErSkeletonFormCard({ fields = 4 }: { fields?: number }) {
  return (
    <ErCard padding="lg" className="space-y-5">
      <div role="status" aria-label="Loading form" className="space-y-5">
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="space-y-2">
            <ErSkeleton className="h-3.5 w-32" />
            <ErSkeleton className="h-11 w-full rounded-er-control" />
          </div>
        ))}
        <div className="flex justify-between pt-2">
          <ErSkeleton className="h-11 w-24 rounded-er-control" />
          <ErSkeleton className="h-11 w-32 rounded-er-control" />
        </div>
      </div>
    </ErCard>
  );
}

export function ErSkeletonAdminOverview() {
  return (
    <div role="status" aria-label="Loading admin overview" className="space-y-6">
      <ErSkeleton className="h-10 w-44" />
      <ErSkeletonKpiGrid count={4} />
      <ErCard padding="lg" className="space-y-4">
        <ErSkeleton className="h-5 w-52" />
        <ErSkeletonListRows rows={3} showBadge={false} />
      </ErCard>
      <ErCard padding="lg" className="space-y-4">
        <ErSkeleton className="h-5 w-36" />
        <ErSkeletonListRows rows={3} showAction={false} />
      </ErCard>
    </div>
  );
}
