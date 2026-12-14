'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { authFetch } from '@/lib/apiClient';
import toast from 'react-hot-toast';
import { useErrandTracking } from '@/hooks/useRealtimeErrands';
import { useRunnerGPSBroadcaster } from '@/hooks/useLiveTracking';
import { LiveErrandRadar } from '@/components/maps/LiveErrandRadar';
import {
  Send,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  KeyRound,
  Compass
} from 'lucide-react';
import { ErBadge, ErButton, ErCard, ErInput, ErSelect } from '@/components/er';
import type { Errand } from '@/types';

export default function RunnerTelemetryPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string | undefined;

  const { tracking, loading: trackingLoading } = useErrandTracking(id);
  const { currentPosition, error: gpsError } = useRunnerGPSBroadcaster(id as string, true);

  const [errand, setErrand] = useState<Errand | null>(null);
  const [statusUpdate, setStatusUpdate] = useState('En route to pickup location');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [arriving, setArriving] = useState(false);

  const loadErrand = async () => {
    if (!id) return;
    try {
      const res = await authFetch(`/api/errands/${id}`);
      const json = await res.json();
      if (res.ok && json?.success && json.errand) {
        setErrand(json.errand as Errand);
      }
    } catch {
      // Ignore silent fetch errors
    }
  };

  useEffect(() => {
    loadErrand();
  }, [id]);

  // Auto-sync form coordinates with live GPS if available
  useEffect(() => {
    if (currentPosition) {
      setLat(currentPosition.lat.toString());
      setLng(currentPosition.lng.toString());
    }
  }, [currentPosition]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !lat || !lng) {
      toast.error('Missing coordinates. Please auto-detect GPS.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authFetch('/api/tracking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          errandId: id,
          statusUpdate: statusUpdate,
          currentLocation: { lat: parseFloat(lat), lng: parseFloat(lng) },
          runnerNotes: notes
        })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      
      toast.success('Status broadcasted successfully');
      setNotes('');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update status');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkArrived = async () => {
    if (!id) return;
    setArriving(true);
    try {
      const res = await authFetch('/api/errands/arrive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          errandId: id,
          ...(lat && lng ? { currentLocation: { lat: parseFloat(lat), lng: parseFloat(lng) } } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || 'Could not mark arrival');
      toast.success('Arrival recorded! Verification PIN unlocked on customer screen.');
      await loadErrand();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to confirm arrival');
    } finally {
      setArriving(false);
    }
  };

  const handleComplete = () => {
    const pin = prompt('Enter the 4-digit PIN provided by the customer to securely unlock escrow:');
    if (!pin) return;

    toast.promise(
      authFetch('/api/tracking/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ errandId: id, pin: pin.trim() })
      }).then(async (res) => {
        const d = await res.json();
        if (!d.success) throw new Error(d.error);
        router.push('/dashboard/runner/tasks');
      }),
      {
        loading: 'Verifying PIN & Unlocking Escrow...',
        success: 'Errand Completed! Escrow unlocked.',
        error: (e) => e.message || 'Failed to complete errand'
      }
    );
  };

  const handleDispute = () => {
    const reason = prompt('Please explain why you are initiating a GPS Lock dispute:');
    if (!reason) return;
    
    toast.promise(
      authFetch('/api/tracking/dispute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ errand_id: id, reason })
      }).then(async (res) => {
        const d = await res.json();
        if (!d.success) throw new Error(d.error);
        router.push('/dashboard/runner');
      }),
      {
        loading: 'Initiating dispute...',
        success: 'Dispute filed successfully.',
        error: (e) => e.message || 'Failed to file dispute'
      }
    );
  };

  if (!id) return <div>Invalid tracking ID</div>;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 md:py-8 space-y-6 animate-fadeIn">

      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-er-divider">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.push('/dashboard/runner/tasks')}
            aria-label="Back to My Errands"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-er-border bg-er-surface hover:bg-er-surface-hover text-er-text transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-er-muted">
              Broadcaster Console
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-er-text tracking-tight">
              Live GPS Telemetry
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {gpsError ? (
            <ErBadge status="cancelled" label="GPS Error" />
          ) : (
            <ErBadge status="in_progress" label="Transmitter Active" />
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* LEFT COLUMN: Transmitter Controls */}
        <div className="lg:col-span-5 space-y-4">
          <ErCard padding="lg" className="space-y-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-er-muted">
              Transmit Status Broadcast
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-er-text uppercase tracking-wider">
                  Current Waypoint Status
                </label>
                <ErSelect
                  value={statusUpdate}
                  onChange={(e) => setStatusUpdate(e.target.value)}
                  className="text-xs font-semibold"
                >
                  <option value="Runner en route to pickup">En route to pickup location</option>
                  <option value="Arrived at pickup location / in queue">Arrived at pickup / waiting in queue</option>
                  <option value="Item secured, heading to dropoff">Item secured, in transit to destination</option>
                  <option value="Arrived at delivery location">Arrived at delivery spot / waiting outside</option>
                </ErSelect>
              </div>

              {/* GPS Coordinates (Read-only as they are auto-detected) */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-er-text uppercase tracking-wider flex items-center justify-between">
                  <span>Location Coordinates</span>
                  <span className="text-[11px] text-er-green-text flex items-center gap-1 font-semibold">
                    <CheckCircle2 className="w-3 h-3" /> Auto-Syncing
                  </span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <ErInput
                    type="text"
                    value={lat}
                    readOnly
                    mono
                    placeholder="Lat..."
                    className="!min-h-[40px] text-xs bg-[var(--surface-secondary)]"
                  />
                  <ErInput
                    type="text"
                    value={lng}
                    readOnly
                    mono
                    placeholder="Lng..."
                    className="!min-h-[40px] text-xs bg-[var(--surface-secondary)]"
                  />
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-er-text uppercase tracking-wider">
                  Customer Note (Optional)
                </label>
                <ErInput
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Wearing red jacket outside faculty gate"
                  className="!min-h-[40px] text-xs"
                />
              </div>

              <ErButton
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                isLoading={submitting}
                className="text-xs"
              >
                <Send className="w-3.5 h-3.5 mr-1.5" />
                Log Official Checkpoint
              </ErButton>
            </form>
          </ErCard>

          {/* Complete & Dispute Fast Actions (Arrival-Gated PIN Release) */}
          <ErCard padding="md" className="space-y-2.5 bg-[var(--surface-secondary)]">
            {errand?.status === 'arrived' ? (
              <ErButton
                onClick={handleComplete}
                variant="primary"
                size="md"
                fullWidth
                className="text-xs"
              >
                <KeyRound className="w-4 h-4 mr-1.5" />
                Enter Customer PIN &amp; Complete
              </ErButton>
            ) : errand?.status === 'completed' ? (
              <div className="flex items-center justify-center gap-2 py-2 text-xs font-bold text-er-green-text">
                <CheckCircle2 className="w-4 h-4" />
                Errand Completed &amp; Settled
              </div>
            ) : (
              <ErButton
                onClick={handleMarkArrived}
                variant="primary"
                size="md"
                fullWidth
                isLoading={arriving}
                className="text-xs"
              >
                <CheckCircle2 className="w-4 h-4 mr-1.5" />
                I&apos;ve Arrived at Drop-off
              </ErButton>
            )}
            <ErButton
              onClick={handleDispute}
              variant="danger-outline"
              size="sm"
              fullWidth
              className="text-xs"
            >
              Customer Refused PIN (GPS Lock Dispute)
            </ErButton>
          </ErCard>
        </div>

        {/* RIGHT COLUMN: Interactive Leaflet Map & Broadcast History */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-er-map rounded-er-card border border-er-border overflow-hidden h-[360px] shadow-[var(--shadow-card)] relative">
             {errand?.pickup_coordinates && errand?.delivery_coordinates ? (
               <LiveErrandRadar 
                 pickup={errand.pickup_coordinates}
                 dropoff={errand.delivery_coordinates}
                 runnerPosition={currentPosition}
               />
             ) : (
               <div className="flex items-center justify-center h-full text-xs text-er-muted">
                 Loading mission coordinates...
               </div>
             )}
          </div>

          {/* Broadcast Logs */}
          <ErCard padding="lg" className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-er-muted">
              Checkpoint Log History
            </h3>
            <div className="divide-y divide-er-divider max-h-48 overflow-y-auto text-xs">
              {trackingLoading ? (
                <p className="text-er-muted py-2">Loading logs…</p>
              ) : tracking.length === 0 ? (
                <p className="text-er-muted py-2">No checkpoints sent yet. Use the transmitter on the left.</p>
              ) : (
                tracking.map((t: any) => (
                  <div key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                    <span className="font-medium text-er-text">{t.status_update}</span>
                    <span suppressHydrationWarning className="text-[11px] text-er-muted font-mono shrink-0">
                      {new Date(t.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))
              )}
            </div>
          </ErCard>
        </div>

      </div>

    </div>
  );
}
