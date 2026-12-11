'use client';

import React, { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { ErButton, ErCard } from '@/components/er';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Auto-reload once if this was a stale chunk mismatch right after a new deployment
    const msg = error?.message || '';
    if (
      (msg.includes('ChunkLoadError') || msg.includes('Loading chunk') || msg.includes('Failed to fetch dynamically imported module')) &&
      !sessionStorage.getItem('er_chunk_reloaded')
    ) {
      sessionStorage.setItem('er_chunk_reloaded', '1');
      window.location.reload();
    }
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <ErCard padding="lg" className="max-w-md w-full text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-er-danger-soft text-er-danger-text mx-auto flex items-center justify-center">
          <AlertTriangle className="w-6 h-6" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold text-er-text">Something went wrong</h1>
        <p className="text-sm text-er-muted break-words">
          {error?.message || 'A temporary display error occurred while loading this page.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <ErButton variant="primary" onClick={() => window.location.reload()}>
            Reload page
          </ErButton>
          <ErButton variant="secondary" onClick={reset}>
            Try again
          </ErButton>
        </div>
      </ErCard>
    </div>
  );
}
