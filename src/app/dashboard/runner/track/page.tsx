'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Radio } from 'lucide-react';
import { ErButton, ErCard, ErFormField, ErInput } from '@/components/er';

export default function RunnerTrackIndexPage() {
  const [errandId, setErrandId] = useState('');
  const router = useRouter();

  const handleGoToTracker = (event: React.FormEvent) => {
    event.preventDefault();
    if (!errandId.trim()) return;
    router.push(`/dashboard/runner/track/${errandId.trim()}`);
  };

  return (
    <div className="max-w-xl mx-auto py-4 sm:py-8 space-y-6">
      <div className="space-y-2">
        <div className="w-11 h-11 rounded-er-control bg-er-green-soft text-er-green-text flex items-center justify-center">
          <Radio className="w-5 h-5" aria-hidden="true" />
        </div>
        <h1 className="text-3xl sm:text-[36px] font-bold text-er-text tracking-tight leading-tight">
          Runner GPS Broadcaster
        </h1>
        <p className="text-sm text-er-muted">
          Enter an assigned errand ID to stream live campus location updates to the requester.
        </p>
      </div>

      <ErCard padding="lg">
        <form onSubmit={handleGoToTracker} className="space-y-4">
          <ErFormField id="runner-track-errand-id" label="Assigned Errand ID" required>
            <ErInput
              id="runner-track-errand-id"
              type="text"
              mono
              value={errandId}
              onChange={(e) => setErrandId(e.target.value)}
              placeholder="Paste errand UUID"
              required
            />
          </ErFormField>

          <ErButton type="submit" variant="primary" size="lg" fullWidth>
            Launch Broadcaster
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </ErButton>
        </form>
      </ErCard>
    </div>
  );
}
