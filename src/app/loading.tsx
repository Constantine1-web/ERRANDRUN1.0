import React from 'react';
import { ErSkeletonDashboardHome } from '@/components/er';

export default function Loading() {
  return (
    <div className="min-h-screen bg-er-bg text-er-text">
      <div className="max-w-[1160px] mx-auto px-4 sm:px-8 py-10">
        <ErSkeletonDashboardHome />
      </div>
    </div>
  );
}
