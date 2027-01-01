'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { authFetch } from '@/lib/apiClient';
import { useErrandRadar } from '@/hooks/useLiveTracking';
import { LiveErrandRadar } from '@/components/maps/LiveErrandRadar';
import type { Errand } from '@/types';
import { formatCurrency } from '@/utils/pricing';
import toast from 'react-hot-toast';
import {
  ErBadge,
  ErBanner,
  ErButton,
  ErCard,
  ErFormField,
  ErModal,
  ErSelect,
  ErSkeletonDetailPage,
  ErTextarea,
  mapErrandStatusToBadge,
} from '@/components/er';

interface RunnerInfo {
  id: string;
  full_name: string;
  phone_number?: string;
  avatar_url?: string | null;
  rating?: number;
  total_errands?: number;
}

export default function ErrandDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string | undefined;

  const [persistedRunnerLoc, setPersistedRunnerLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [persistedUpdatedAt, setPersistedUpdatedAt] = useState<number | null>(null);
  const [trackingLogs, setTrackingLogs] = useState<any[]>([]);

  const { runnerPosition, lastUpdatedAt, isLive } = useErrandRadar(
    id || '',
    persistedRunnerLoc,
    persistedUpdatedAt,
  );
  const [errand, setErrand] = useState<Errand | null>(null);
  const [runner, setRunner] = useState<RunnerInfo | null>(null);
  const [loading, setLoading] = useState(true);

  // Modals
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState('Item not delivered / Missing');
  const [disputeDesc, setDisputeDesc] = useState('');
  const [submittingDispute, setSubmittingDispute] = useState(false);

  const [ratingOpen, setRatingOpen] = useState(false);
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingReview, setRatingReview] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);
  const [hasRated, setHasRated] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [runnerAvatarError, setRunnerAvatarError] = useState(false);
  const [receiptImgError, setReceiptImgError] = useState(false);

  useEffect(() => {
    if (!id) return;

    const load = async () => {
      setLoading(true);
      try {
        const res = await authFetch(`/api/errands/${id}`);
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success && json.errand) {
          setErrand(json.errand as Errand);
          if (json.runner) setRunner(json.runner as RunnerInfo);
          if (Array.isArray(json.tracking)) {
            setTrackingLogs(json.tracking);
            const latestWithLoc = json.tracking.find(
              (t: any) =>
                t?.current_location &&
                typeof t.current_location.lat === 'number' &&
                typeof t.current_location.lng === 'number',
            );
            if (latestWithLoc) {
              setPersistedRunnerLoc({
                lat: latestWithLoc.current_location.lat,
                lng: latestWithLoc.current_location.lng,
              });
              setPersistedUpdatedAt(
                latestWithLoc.timestamp ? new Date(latestWithLoc.timestamp).getTime() : Date.now(),
              );
            }
          }
          if (json.errand.status === 'completed') {
            const rRes = await authFetch(`/api/ratings?errandId=${json.errand.id}`)
              .then((r) => r.json())
              .catch(() => null);
            const list = Array.isArray(rRes?.ratings) ? rRes.ratings : [];
            if (rRes?.success && list.some((r: any) => r.rater_id === json.errand.requester_id)) {
              setHasRated(true);
            }
          }
        }
      } catch (err) {
        console.warn('Errand load error:', err);
      } finally {
        setLoading(false);
      }
    };

    load();

    const channel = supabase
      .channel(`errand_live_${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'errands', filter: `id.eq.${id}` }, (payload) => {
        if (payload.new && typeof payload.new === 'object') {
          const {
            delivery_pin: _ignoredPin,
            receipt_photo_url: incomingReceipt,
            ...safeUpdate
          } = payload.new as Record<string, any>;

          setErrand((prev) => (prev ? { ...prev, ...safeUpdate } : (safeUpdate as Errand)));

          if (safeUpdate.status === 'completed') {
            window.dispatchEvent(new Event('er-wallet-updated'));
          }

          // Re-fetch authorized server payload so delivery_pin unlocks strictly at 'arrived',
          // runner avatar resolves to a signed URL, and receipt_photo_url never turns into a raw path.
          if (
            safeUpdate.status === 'in_progress' ||
            safeUpdate.status === 'arrived' ||
            safeUpdate.status === 'completed' ||
            safeUpdate.runner_id ||
            incomingReceipt
          ) {
            authFetch(`/api/errands/${id}`)
              .then((r) => r.json())
              .then((json) => {
                if (json?.success && json.errand) {
                  setErrand(json.errand as Errand);
                  setReceiptImgError(false);
                  if (json.runner) {
                    setRunner(json.runner as RunnerInfo);
                    setRunnerAvatarError(false);
                  }
                  if (Array.isArray(json.tracking)) {
                    setTrackingLogs(json.tracking);
                  }
                }
              })
              .catch(() => null);
          }
        }
      })
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'errand_tracking', filter: `errand_id=eq.${id}` },
        (payload) => {
          const row = payload.new as Record<string, any> | null;
          if (!row?.id) return;
          setTrackingLogs((prev) => (prev.some((t) => t.id === row.id) ? prev : [row, ...prev]));
        },
      )
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, [id]);

  const handleCopyPin = () => {
    if (!errand?.delivery_pin) return;
    navigator.clipboard.writeText(errand.delivery_pin);
    toast.success('Delivery PIN copied');
  };

  const handleCancelErrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!errand) return;
    setCancelling(true);
    try {
      const res = await authFetch('/api/errands/cancel', {
        method: 'POST',
        body: JSON.stringify({ errandId: errand.id, reason: cancelReason }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data?.error || 'Cancellation failed');
      toast.success('Errand cancelled and escrow refunded');
      setErrand((prev) => (prev ? { ...prev, status: 'cancelled' } : prev));
      setCancelOpen(false);
    } catch (err: any) {
      toast.error(err?.message || 'Could not cancel errand');
    } finally {
      setCancelling(false);
    }
  };

  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!errand) return;
    setSubmittingDispute(true);
    try {
      const res = await authFetch('/api/disputes', {
        method: 'POST',
        body: JSON.stringify({ errandId: errand.id, reason: disputeReason, description: disputeDesc }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data?.error || 'Could not report issue');
      toast.success('Issue reported to campus support');
      setDisputeOpen(false);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to report issue');
    } finally {
      setSubmittingDispute(false);
    }
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!errand || !errand.runner_id) return;
    setSubmittingRating(true);
    try {
      const res = await authFetch('/api/ratings', {
        method: 'POST',
        body: JSON.stringify({
          errandId: errand.id,
          rateeId: errand.runner_id,
          rating: ratingStars,
          review: ratingReview,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data?.error || 'Failed to submit rating');
      toast.success('Thank you for rating your Runner');
      setHasRated(true);
      setRatingOpen(false);
    } catch (err: any) {
      toast.error(err?.message || 'Could not submit rating');
    } finally {
      setSubmittingRating(false);
    }
  };

  if (loading) {
    return <ErSkeletonDetailPage />;
  }

  if (!errand) {
    return (
      <ErCard padding="lg" className="text-center space-y-4">
        <h1 className="text-xl font-bold text-er-text">Errand not found</h1>
        <ErButton variant="secondary" onClick={() => router.push('/dashboard/errands')}>
          Back to Activity
        </ErButton>
      </ErCard>
    );
  }

  const shortCode = `#ER-${errand.id.slice(0, 4).toUpperCase()}`;
  const isArrived = errand.status === 'arrived';
  const pinDigits = isArrived && errand.delivery_pin ? errand.delivery_pin.split('').join(' ') : null;
  const itemBudget = Number(errand.item_budget || 0);
  const actualCost = Number(errand.actual_item_cost || 0);
  const changeRefund = Math.max(0, itemBudget - actualCost);

  const runnerInitials = (runner?.full_name || 'RN')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const createdTime = new Date(errand.created_at).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link href="/dashboard/errands" className="text-sm text-er-muted hover:text-er-text transition-colors">
            Back to Activity
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl sm:text-[36px] font-bold tracking-tight text-er-text leading-tight">
              {errand.title}
            </h1>
            <ErBadge
              status={mapErrandStatusToBadge(errand.status)}
              label={errand.status === 'arrived' ? 'Runner arrived' : undefined}
            />
          </div>
          <p className="text-xs font-mono text-er-muted">{shortCode}</p>
        </div>

        {errand.status !== 'cancelled' && (
          <ErButton variant="warning" size="sm" onClick={() => setDisputeOpen(true)}>
            Report Issue
          </ErButton>
        )}
      </div>

      {/* Status-Specific Top Banners (Finding Runner / Arrived / Cancelled / Completed) */}
      {errand.status === 'unassigned' && (
        <ErBanner variant="info">
          Finding your Runner — your escrow is secured and nearby verified students have been notified.
        </ErBanner>
      )}
      {errand.status === 'arrived' && (
        <ErBanner variant="highlight">
          Your Runner has arrived at the drop-off point. Inspect your delivery first, then share the 4-digit PIN below to release escrow.
        </ErBanner>
      )}
      {errand.status === 'cancelled' && (
        <ErBanner variant="danger">
          This errand was cancelled. Your escrowed funds have been refunded to your wallet.
        </ErBanner>
      )}
      {errand.status === 'completed' && (
        <ErBanner variant="info">
          Errand completed and payment released. {changeRefund > 0 ? `${formatCurrency(changeRefund)} unspent item budget refunded.` : ''}
        </ErBanner>
      )}

      {/* 2-Column Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column */}
        <div className="lg:col-span-7 space-y-5">
          {/* Map */}
          <div className="h-[280px] sm:h-[320px] rounded-er-card overflow-hidden border border-er-border bg-er-map relative">
            {errand.pickup_coordinates && errand.delivery_coordinates ? (
              <LiveErrandRadar
                pickup={errand.pickup_coordinates}
                dropoff={errand.delivery_coordinates}
                runnerPosition={runnerPosition || undefined}
                status={errand.status}
                lastUpdatedAt={lastUpdatedAt}
                pickupLabel={errand.pickup_location}
                dropoffLabel={errand.delivery_location}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center gap-2">
                <p className="text-sm font-semibold text-er-text">
                  {errand.pickup_location} → {errand.delivery_location}
                </p>
                <p className="text-xs text-er-muted">
                  {runnerPosition
                    ? `Runner GPS active (${runnerPosition.lat.toFixed(4)}, ${runnerPosition.lng.toFixed(4)})`
                    : 'No GPS coordinates pinned for pickup/drop-off on this request.'}
                </p>
              </div>
            )}
          </div>

          {trackingLogs.filter((t) => t?.status_update && t.status_update !== 'GPS location ping').length > 0 && (
            <ErCard padding="md" className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-er-text">Runner Checkpoints</h2>
                {isLive && (
                  <span className="text-[11px] font-semibold text-er-green-text">● Live GPS connected</span>
                )}
              </div>
              <div className="divide-y divide-er-divider max-h-40 overflow-y-auto text-xs">
                {trackingLogs
                  .filter((t) => t?.status_update && t.status_update !== 'GPS location ping')
                  .slice(0, 6)
                  .map((log: any) => (
                    <div key={log.id} className="py-2 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-er-text">{log.status_update}</p>
                        {log.runner_notes && (
                          <p className="text-er-muted mt-0.5">{log.runner_notes}</p>
                        )}
                      </div>
                      <span suppressHydrationWarning className="font-mono text-[11px] text-er-muted shrink-0">
                        {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  ))}
              </div>
            </ErCard>
          )}

          {/* Live Status Card */}
          <ErCard padding="lg" className="space-y-4">
            <h2 className="text-lg font-bold text-er-text">Live status</h2>
            <ol className="space-y-3 text-sm">
              <li className="flex justify-between gap-4">
                <span className="text-er-text">Errand requested</span>
                <span className="font-mono text-er-muted">{createdTime}</span>
              </li>
              <li className="flex justify-between gap-4">
                <span className={runner ? 'text-er-text' : 'text-er-muted'}>Runner matched</span>
                <span className="font-mono text-er-muted">{runner ? 'Matched' : 'Searching'}</span>
              </li>
              <li className="flex justify-between gap-4">
                <span className={['in_progress', 'arrived', 'completed'].includes(errand.status) ? 'text-er-text' : 'text-er-muted'}>
                  Item purchased
                </span>
                <span className="font-mono text-er-muted">
                  {['in_progress', 'arrived', 'completed'].includes(errand.status) ? 'Confirmed' : 'Pending'}
                </span>
              </li>
              <li className="flex justify-between gap-4">
                <span className={errand.status === 'in_progress' ? 'font-bold text-er-text' : 'text-er-muted'}>
                  On the way to {errand.delivery_location}
                </span>
                <span className={`font-semibold ${errand.status === 'in_progress' ? 'text-er-green-text' : 'text-er-muted'}`}>
                  {errand.status === 'in_progress'
                    ? 'Now'
                    : ['arrived', 'completed'].includes(errand.status)
                    ? 'Done'
                    : 'Pending'}
                </span>
              </li>
              <li className="flex justify-between gap-4">
                <span className={errand.status === 'arrived' ? 'font-bold text-er-text' : 'text-er-muted'}>
                  Runner arrived at drop-off
                </span>
                <span className={`font-semibold ${errand.status === 'arrived' ? 'text-er-green-text' : 'text-er-muted'}`}>
                  {errand.status === 'arrived' ? 'Arrived' : errand.status === 'completed' ? 'Done' : 'Pending'}
                </span>
              </li>
              <li className="flex justify-between gap-4">
                <span className={errand.status === 'completed' ? 'font-bold text-er-text' : 'text-er-muted'}>
                  Delivered
                </span>
                <span className={errand.status === 'completed' ? 'font-semibold text-er-green-text' : 'text-er-muted'}>
                  {errand.status === 'completed' ? 'Completed' : 'Pending'}
                </span>
              </li>
            </ol>
          </ErCard>

          {/* Item Purchase Escrow Card */}
          {itemBudget > 0 && (
            <ErCard padding="lg" className="space-y-4">
              <h2 className="text-lg font-bold text-er-text">Item Purchase Escrow</h2>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <p className="text-xs text-er-muted">Budget held</p>
                  <p className="font-mono text-base font-bold text-er-text mt-1">{formatCurrency(itemBudget)}</p>
                </div>
                <div>
                  <p className="text-xs text-er-muted">Actual cost logged</p>
                  <p className="font-mono text-base font-bold text-er-text mt-1">{formatCurrency(actualCost)}</p>
                </div>
                <div>
                  <p className="text-xs text-er-muted">Change refund</p>
                  <p className="font-mono text-base font-bold text-er-text mt-1">{formatCurrency(changeRefund)}</p>
                </div>
              </div>
              {errand.receipt_photo_url && (
                <ErButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setReceiptOpen(true)}
                >
                  View receipt photo
                </ErButton>
              )}
            </ErCard>
          )}
        </div>

        {/* Right Column */}
        <div className="lg:col-span-5 space-y-5">
          {/* Arrival-Gated DELIVERY PIN Card */}
          {isArrived && pinDigits ? (
            <ErCard variant="navy" padding="lg" className="space-y-4">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--featured-muted)]">
                DELIVERY PIN
              </p>
              <p className="font-mono text-4xl font-bold tracking-[0.18em] text-[var(--featured-text)]">
                {pinDigits}
              </p>
              <p className="text-xs text-[var(--featured-muted)] leading-relaxed">
                Your Runner has arrived. Share this code only after receiving your item — this releases escrow payment.
              </p>
              <ErButton variant="primary" size="sm" onClick={handleCopyPin}>
                Copy
              </ErButton>
            </ErCard>
          ) : ['payment_pending', 'unassigned', 'assigned', 'in_progress'].includes(errand.status) ? (
            <ErCard padding="lg" className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-er-muted">
                ESCROW VERIFICATION PROTECTION
              </p>
              <p className="text-sm font-bold text-er-text">4-digit PIN hidden until Runner arrival</p>
              <p className="text-xs text-er-muted leading-relaxed">
                For your security, your verification code stays locked until your Runner reaches {errand.delivery_location} and confirms arrival.
              </p>
            </ErCard>
          ) : null}

          {/* YOUR RUNNER Card */}
          <ErCard padding="lg" className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-er-muted">
              YOUR RUNNER
            </p>
            {runner ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {runner.avatar_url && !runnerAvatarError ? (
                    <img
                      src={runner.avatar_url}
                      alt={`${runner.full_name} profile`}
                      onError={() => setRunnerAvatarError(true)}
                      className="w-11 h-11 rounded-full object-cover border border-er-border shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-[var(--avatar-bg)] text-[var(--avatar-text)] flex items-center justify-center text-sm font-bold shrink-0">
                      {runnerInitials}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-er-text truncate">{runner.full_name}</p>
                    <p className="text-xs text-er-muted">
                      {Number(runner.rating || 5).toFixed(1)} rating · {runner.total_errands || 0} jobs
                    </p>
                  </div>
                </div>
                {runner.phone_number && (
                  <a
                    href={`tel:${runner.phone_number}`}
                    className="text-sm font-semibold text-er-green-text hover:underline"
                  >
                    Call
                  </a>
                )}
              </div>
            ) : (
              <p className="text-sm text-er-muted">Waiting for a verified Runner to accept...</p>
            )}
          </ErCard>

          {/* Cancel / Rate Policy Card */}
          <ErCard padding="md" className="space-y-3">
            {errand.status === 'unassigned' ? (
              <>
                <p className="text-xs text-er-muted">
                  You can cancel this errand for a full refund before a Runner accepts.
                </p>
                <ErButton variant="danger-outline" size="sm" fullWidth onClick={() => setCancelOpen(true)}>
                  Cancel Errand
                </ErButton>
              </>
            ) : errand.status === 'completed' && !hasRated && runner ? (
              <>
                <p className="text-xs text-er-muted">
                  Your delivery is complete. Share feedback to help keep UniUyo Runners trusted.
                </p>
                <ErButton variant="primary" size="sm" fullWidth onClick={() => setRatingOpen(true)}>
                  Rate Runner
                </ErButton>
              </>
            ) : (
              <p className="text-xs text-er-muted leading-relaxed">
                Cancel Errand is available only before a Runner accepts. Rate Runner appears after delivery.
              </p>
            )}
          </ErCard>
        </div>
      </div>

      {/* Cancel Errand Confirmation Modal */}
      {/* In-App Receipt Photo Preview Modal */}
      <ErModal
        open={receiptOpen}
        title="Item Receipt Proof"
        subtitle={`Logged cost: ${formatCurrency(actualCost)} of ${formatCurrency(itemBudget)} budget`}
        onClose={() => setReceiptOpen(false)}
      >
        <div className="space-y-4">
          {errand.receipt_photo_url && !receiptImgError ? (
            <img
              src={errand.receipt_photo_url}
              alt="Runner uploaded item receipt"
              onError={() => setReceiptImgError(true)}
              className="w-full max-h-[60vh] rounded-er-control object-contain border border-er-border bg-[var(--surface-secondary)] er-media-surface"
            />
          ) : (
            <p className="text-sm text-er-muted text-center py-6">
              {receiptImgError
                ? 'Could not load receipt photo. Close and refresh the page to get a fresh link.'
                : 'No receipt image attached.'}
            </p>
          )}
          <div className="flex items-center justify-between text-xs text-er-muted pt-2 border-t border-er-divider">
            <span>Expected change refund</span>
            <span className="font-mono font-bold text-er-text">{formatCurrency(changeRefund)}</span>
          </div>
          <ErButton variant="primary" fullWidth onClick={() => setReceiptOpen(false)}>
            Close
          </ErButton>
        </div>
      </ErModal>

      <ErModal
        open={cancelOpen}
        title="Cancel errand"
        subtitle="Your full escrowed balance will be refunded immediately to your wallet."
        onClose={() => setCancelOpen(false)}
      >
        <form onSubmit={handleCancelErrand} className="space-y-4">
          <ErFormField id="cancel-reason" label="Reason (optional)">
            <ErTextarea
              id="cancel-reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Why are you cancelling?"
              rows={3}
            />
          </ErFormField>
          <div className="flex flex-col gap-2.5">
            <ErButton type="submit" variant="danger" fullWidth isLoading={cancelling}>
              Confirm cancellation
            </ErButton>
            <ErButton variant="secondary" fullWidth onClick={() => setCancelOpen(false)}>
              Keep errand
            </ErButton>
          </div>
        </form>
      </ErModal>

      {/* Report Issue Modal */}
      <ErModal
        open={disputeOpen}
        title="Report Issue"
        subtitle="Describe what went wrong and our campus ops team will review your escrow."
        onClose={() => setDisputeOpen(false)}
      >
        <form onSubmit={handleSubmitDispute} className="space-y-4">
          <ErFormField id="dispute-reason" label="Issue type" required>
            <ErSelect
              id="dispute-reason"
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
            >
              <option value="Item not delivered / Missing">Item not delivered / Missing</option>
              <option value="Wrong item or receipt mismatch">Wrong item or receipt mismatch</option>
              <option value="Runner unresponsive">Runner unresponsive</option>
              <option value="Other issue">Other issue</option>
            </ErSelect>
          </ErFormField>
          <ErFormField id="dispute-desc" label="Details" required>
            <ErTextarea
              id="dispute-desc"
              value={disputeDesc}
              onChange={(e) => setDisputeDesc(e.target.value)}
              placeholder="Provide details so we can resolve quickly"
              rows={4}
              required
            />
          </ErFormField>
          <ErButton type="submit" variant="primary" fullWidth isLoading={submittingDispute}>
            Submit report
          </ErButton>
        </form>
      </ErModal>

      {/* Rate Runner Modal */}
      <ErModal
        open={ratingOpen}
        title="Rate your Runner"
        subtitle={runner ? `How was your delivery with ${runner.full_name}?` : undefined}
        onClose={() => setRatingOpen(false)}
      >
        <form onSubmit={handleSubmitRating} className="space-y-4">
          <div className="flex items-center gap-2" role="radiogroup" aria-label="Star rating">
            {[1, 2, 3, 4, 5].map((star) => (
              <ErButton
                key={star}
                variant={ratingStars >= star ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setRatingStars(star)}
              >
                {star}
              </ErButton>
            ))}
          </div>
          <ErFormField id="rating-review" label="Review (optional)">
            <ErTextarea
              id="rating-review"
              value={ratingReview}
              onChange={(e) => setRatingReview(e.target.value)}
              placeholder="Fast, polite, accurate receipt..."
              rows={3}
            />
          </ErFormField>
          <ErButton type="submit" variant="primary" fullWidth isLoading={submittingRating}>
            Submit rating
          </ErButton>
        </form>
      </ErModal>
    </div>
  );
}
