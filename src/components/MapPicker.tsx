'use client';

import dynamic from 'next/dynamic';
import { ErCard, ErSkeleton } from '@/components/er';

const MapPickerInner = dynamic(() => import('./MapPickerInner'), {
  ssr: false,
  loading: () => (
    <div
      role="status"
      aria-label="Loading campus map"
      className="fixed inset-0 z-[var(--z-modal)] bg-[var(--backdrop)] backdrop-blur-sm flex items-center justify-center p-4"
    >
      <ErCard padding="lg" className="w-full max-w-2xl space-y-4 bg-[var(--surface-raised)] shadow-[var(--shadow-modal)]">
        <ErSkeleton className="h-6 w-44" />
        <ErSkeleton className="h-72 w-full rounded-er-control" />
        <div className="flex justify-end gap-3">
          <ErSkeleton className="h-11 w-24 rounded-er-control" />
          <ErSkeleton className="h-11 w-32 rounded-er-control" />
        </div>
      </ErCard>
    </div>
  ),
});

export function MapPicker(props: any) {
  return <MapPickerInner {...props} />;
}
