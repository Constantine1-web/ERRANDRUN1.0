'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { authFetch } from '@/lib/apiClient';
import { RunnerGuard } from '@/components/guards/RunnerGuard';
import { formatCurrency } from '@/utils/pricing';
import { LiveErrandRadar } from '@/components/maps/LiveErrandRadar';
import { useActiveRunnerGPS } from '@/components/tracking/ActiveErrandGPSManager';
import toast from 'react-hot-toast';
import {
  ErBadge,
  ErBanner,
  ErButton,
  ErCard,
  ErFileInput,
  ErFormField,
  ErInput,
  ErModal,
  ErSkeletonDetailPage,
  ErTextarea,
  mapErrandStatusToBadge,
} from '@/components/er';

interface ErrandDetail {
  id: string;
  title: string;
  description?: string;
  pickup_location: string;
  delivery_location: string;
  pickup_coordinates?: { lat: number; lng: number } | null;
  delivery_coordinates?: { lat: number; lng: number } | null;
  total_fee: number;
  runner_amount?: number | null;
  item_budget?: number;
  actual_item_cost?: number;
  receipt_photo_url?: string | null;
  status: string;
}

type IssueType = 'VENDOR_CLOSED' | 'ITEM_OUT_OF_STOCK' | 'RECIPIENT_UNREACHABLE';

function AcceptedMissionInner() {
  const params = useParams();
  const errandId = params?.id as string | undefined;
  const router = useRouter();
  const { currentPosition, lastPingAt, refreshActiveErrands } = useActiveRunnerGPS();

  const [errand, setErrand] = useState<ErrandDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState<'pickup' | 'in_transit' | 'arrived' | 'completed'>('pickup');
  const [pin, setPin] = useState('');
  const [actualItemCost, setActualItemCost] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!receiptFile) {
      setReceiptPreview(null);
      return;
    }
    const url = URL.createObjectURL(receiptFile);
    setReceiptPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [receiptFile]);

  // Quick-issue modal (Phase 4 API)
  const [issueModalType, setIssueModalType] = useState<IssueType | null>(null);
  const [issueNotes, setIssueNotes] = useState('');
  const [sendingIssue, setSendingIssue] = useState(false);

  useEffect(() => {
    if (!errandId) return;
    const load = async () => {
      try {
        const res = await authFetch(`/api/errands/${errandId}`);
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success && json.errand) {
          const data = json.errand as ErrandDetail;
          setErrand(data);
          if (data.actual_item_cost) setActualItemCost(String(data.actual_item_cost));
          if (data.status === 'in_progress') setPhase('in_transit');
          if (data.status === 'arrived') setPhase('arrived');
          if (data.status === 'completed') setPhase('completed');
        }
      } catch (err) {
        console.warn('Accepted errand load warning:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [errandId]);

  const handleStartDelivery = async () => {
    if (!errandId || !errand) return;
    const budget = Number(errand.item_budget || 0);
    const parsedCost = Number(actualItemCost || 0);

    if (budget > 0 && (isNaN(parsedCost) || parsedCost < 0 || parsedCost > budget)) {
      toast.error(`Actual item cost must be between ₦0 and ${formatCurrency(budget)}`);
      return;
    }

    setSubmitting(true);
    try {
      if (budget > 0) {
        const formData = new FormData();
        formData.append('errandId', errandId);
        formData.append('actualItemCost', String(parsedCost));
        if (receiptFile) {
          formData.append('receiptFile', receiptFile);
        }

        const res = await authFetch('/api/errands/receipt', {
          method: 'POST',
          body: formData,
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json?.error || 'Could not save receipt');
        setErrand((prev) =>
          prev
            ? {
                ...prev,
                actual_item_cost: parsedCost,
                receipt_photo_url: json.errand?.receipt_photo_url || prev.receipt_photo_url,
              }
            : prev,
        );
      }

      const trackRes = await authFetch('/api/tracking', {
        method: 'POST',
        body: JSON.stringify({
          errandId,
          statusUpdate: 'Item picked up — heading to drop-off',
          ...(currentPosition ? { currentLocation: currentPosition } : {}),
        }),
      });
      if (!trackRes.ok) {
        const { error } = await supabase.from('errands').update({ status: 'in_progress' }).eq('id', errandId);
        if (error) throw error;
      }

      setErrand((prev) => (prev ? { ...prev, status: 'in_progress' } : prev));
      setPhase('in_transit');
      window.dispatchEvent(new Event('er-active-errands-refresh'));
      toast.success('Pickup confirmed. Head to drop-off and tap "I\'ve Arrived" when you get there.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update status');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkArrived = async () => {
    if (!errandId) return;
    setSubmitting(true);
    try {
      const res = await authFetch('/api/errands/arrive', {
        method: 'POST',
        body: JSON.stringify({
          errandId,
          ...(currentPosition ? { currentLocation: currentPosition } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || 'Could not confirm arrival');
      }
      setErrand((prev) => (prev ? { ...prev, status: 'arrived' } : prev));
      setPhase('arrived');
      window.dispatchEvent(new Event('er-active-errands-refresh'));
      toast.success('Arrival confirmed! Ask the customer for their 4-digit PIN.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to mark arrival');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!errandId || pin.trim().length !== 4) {
      toast.error('Enter the 4-digit PIN from the student.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/tracking/complete', {
        method: 'POST',
        body: JSON.stringify({ errandId, pin: pin.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || 'Incorrect PIN');

      setPhase('completed');
      await refreshActiveErrands();
      window.dispatchEvent(new Event('er-wallet-updated'));
      if (json.payoutPending) {
        toast.success(json.message || 'Delivery confirmed. Payout is pending admin review.');
      } else {
        const totalCredited = Number(json.runnerAmount || 0) + Number(json.reimbursementAmount || 0);
        toast.success(
          totalCredited > 0
            ? `Delivery confirmed! ${formatCurrency(totalCredited)} credited to your wallet.`
            : 'Delivery confirmed! Payout credited to your wallet.',
        );
      }
    } catch (err: any) {
      toast.error(err?.message || 'PIN verification failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportQuickIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!errandId || !issueModalType) return;
    setSendingIssue(true);
    try {
      const res = await authFetch('/api/errands/issue', {
        method: 'POST',
        body: JSON.stringify({ errandId, issueType: issueModalType, notes: issueNotes.trim() || undefined }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || 'Could not report issue');
      toast.success('Update sent to requester');
      setIssueModalType(null);
      setIssueNotes('');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to send issue');
    } finally {
      setSendingIssue(false);
    }
  };

  if (loading) return <ErSkeletonDetailPage />;
  if (!errand) {
    return (
      <ErCard padding="lg" className="text-center space-y-4">
        <p className="text-lg font-bold text-er-text">Errand not found</p>
        <ErButton variant="secondary" onClick={() => router.push('/dashboard/runner/tasks')}>
          Back to My Errands
        </ErButton>
      </ErCard>
    );
  }

  const totalFee = Number(errand.total_fee || 0);
  const storedPayout = Number(errand.runner_amount || 0);
  const deliveryPayout = storedPayout > 0 ? storedPayout : Math.round(totalFee * 0.8);
  const payoutPercent = totalFee > 0 ? Math.round((deliveryPayout / totalFee) * 100) : 80;
  const itemBudget = Number(errand.item_budget || 0);
  const shortCode = `#ER-${errand.id.slice(0, 4).toUpperCase()}`;

  return (
    <div className="max-w-2xl space-y-6">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href="/dashboard/runner/tasks" className="text-sm text-er-muted hover:text-er-text">
            Back to My Errands
          </Link>
          {phase !== 'completed' && (
            <Link
              href={`/dashboard/runner/track/${errand.id}`}
              className="text-sm font-semibold text-er-green-text hover:underline"
            >
              Open Live GPS
            </Link>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold text-er-text">{errand.title}</h1>
          <ErBadge
            status={mapErrandStatusToBadge(phase === 'completed' ? 'completed' : errand.status)}
            label={phase === 'arrived' ? 'Arrived · Awaiting PIN' : undefined}
          />
        </div>
        <p className="text-xs font-mono text-er-muted">{shortCode}</p>
      </div>

      {/* Featured Payout Summary */}
      <ErCard variant="navy" padding="lg" className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[var(--featured-muted)]">Runner Delivery Payout ({payoutPercent}%)</p>
          <p className="font-mono text-3xl font-bold text-[var(--featured-text)] mt-1">{formatCurrency(deliveryPayout)}</p>
        </div>
        {itemBudget > 0 && (
          <div className="text-right">
            <p className="text-xs text-[var(--featured-muted)]">Item Purchase Escrow</p>
            <p className="font-mono text-xl font-bold text-[var(--link)] mt-1">{formatCurrency(itemBudget)}</p>
          </div>
        )}
      </ErCard>

      {/* Live Campus Route & GPS Map */}
      {phase !== 'completed' && errand.pickup_coordinates && errand.delivery_coordinates && (
        <div className="h-[260px] rounded-er-card overflow-hidden border border-er-border bg-er-map">
          <LiveErrandRadar
            pickup={errand.pickup_coordinates}
            dropoff={errand.delivery_coordinates}
            runnerPosition={currentPosition}
            status={errand.status}
            lastUpdatedAt={lastPingAt}
            pickupLabel={errand.pickup_location}
            dropoffLabel={errand.delivery_location}
          />
        </div>
      )}

      {/* Stage 1: Pickup + Receipt Logging */}
      {phase === 'pickup' && (
        <ErCard padding="lg" className="space-y-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-er-green-text">Stage 1 of 3</p>
            <h2 className="text-xl font-bold text-er-text mt-1">Pickup &amp; Receipt Logging</h2>
            <p className="text-sm text-er-muted mt-1">Pickup location: {errand.pickup_location}</p>
          </div>

          {itemBudget > 0 && (
            <div className="space-y-4 pt-2 border-t border-er-divider">
              <ErBanner variant="info">
                Enter the exact item cost spent (max {formatCurrency(itemBudget)}). Unspent change is automatically refunded to the student on PIN completion.
              </ErBanner>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ErFormField id="actual-item-cost" label="Actual item cost (₦)" required>
                  <ErInput
                    id="actual-item-cost"
                    type="number"
                    min={0}
                    max={itemBudget}
                    step={50}
                    mono
                    value={actualItemCost}
                    onChange={(e) => setActualItemCost(e.target.value)}
                    placeholder={`0 - ${itemBudget}`}
                    required
                  />
                </ErFormField>
                <ErFormField
                  id="receipt-photo-file"
                  label="Receipt or item photo (optional)"
                  hint="JPEG, PNG, or WebP up to 5MB"
                >
                  <ErFileInput
                    id="receipt-photo-file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      if (file && file.size > 5 * 1024 * 1024) {
                        toast.error('Receipt photo must be 5 MB or smaller.');
                        e.target.value = '';
                        return;
                      }
                      setReceiptFile(file);
                    }}
                  />
                  {receiptPreview ? (
                    <div className="mt-2 rounded-er-control border border-er-border bg-[var(--surface-secondary)] p-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={receiptPreview}
                          alt="Selected receipt preview"
                          className="w-12 h-12 rounded object-cover border border-er-border shrink-0"
                        />
                        <span className="text-xs font-medium text-er-text truncate">
                          {receiptFile?.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReceiptFile(null)}
                        className="text-xs font-semibold text-er-danger hover:underline shrink-0 px-2 py-1"
                      >
                        Remove
                      </button>
                    </div>
                  ) : errand.receipt_photo_url ? (
                    <div className="mt-2 rounded-er-control border border-er-border bg-[var(--surface-secondary)] p-2 flex items-center gap-2.5">
                      <img
                        src={errand.receipt_photo_url}
                        alt="Saved receipt"
                        className="w-12 h-12 rounded object-cover border border-er-border shrink-0"
                      />
                      <span className="text-xs font-medium text-er-text">Receipt photo already saved</span>
                    </div>
                  ) : null}
                </ErFormField>
              </div>
            </div>
          )}

          <ErButton variant="primary" fullWidth isLoading={submitting} onClick={handleStartDelivery}>
            Item Secured — Start Delivery
          </ErButton>
        </ErCard>
      )}

      {/* Stage 2: In Transit — Confirm Arrival before PIN unlocks */}
      {phase === 'in_transit' && (
        <ErCard padding="lg" className="space-y-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-er-green-text">Stage 2 of 3</p>
            <h2 className="text-xl font-bold text-er-text mt-1">Head to Drop-off &amp; Confirm Arrival</h2>
            <p className="text-sm text-er-muted mt-1">Dropoff location: {errand.delivery_location}</p>
          </div>

          <ErBanner variant="info">
            The 4-digit payment verification PIN stays locked until you arrive at {errand.delivery_location} and tap &ldquo;I&apos;ve Arrived&rdquo;.
          </ErBanner>

          <ErButton variant="primary" fullWidth isLoading={submitting} onClick={handleMarkArrived}>
            I&apos;ve Arrived at Drop-off
          </ErButton>
        </ErCard>
      )}

      {/* Stage 3: Arrived & 4-Digit PIN Verification */}
      {phase === 'arrived' && (
        <ErCard padding="lg" className="space-y-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-er-green-text">Stage 3 of 3</p>
            <h2 className="text-xl font-bold text-er-text mt-1">Arrival Confirmed — Enter 4-Digit PIN</h2>
            <p className="text-sm text-er-muted mt-1">Dropoff location: {errand.delivery_location}</p>
          </div>

          <ErBanner variant="highlight">
            Arrival confirmed. Ask the customer for the 4-digit PIN displayed on their tracking screen to release escrow.
          </ErBanner>

          <form onSubmit={handleVerifyPin} className="space-y-4">
            <ErFormField id="delivery-pin-input" label="Customer 4-digit PIN" required>
              <ErInput
                id="delivery-pin-input"
                type="text"
                inputMode="numeric"
                maxLength={4}
                mono
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4827"
                className="text-center text-2xl tracking-[0.4em]"
                required
              />
            </ErFormField>
            <ErButton type="submit" variant="primary" fullWidth isLoading={submitting}>
              Verify PIN &amp; Complete
            </ErButton>
          </form>
        </ErCard>
      )}

      {/* Completed State */}
      {phase === 'completed' && (
        <ErCard padding="lg" className="space-y-4">
          <h2 className="text-xl font-bold text-er-text">Errand completed</h2>
          <ErBanner variant="info">
            Payment has been released to your Runner wallet.
          </ErBanner>
          <ErButton variant="primary" onClick={() => router.push('/dashboard/runner/tasks')}>
            Back to My Errands
          </ErButton>
        </ErCard>
      )}

      {/* Structured Quick-Issue Buttons */}
      {phase !== 'completed' && (
        <ErCard padding="md" className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-er-muted">Quick Issue Actions</p>
          <div className="flex flex-wrap gap-2">
            <ErButton variant="secondary" size="sm" onClick={() => setIssueModalType('VENDOR_CLOSED')}>
              Vendor closed
            </ErButton>
            <ErButton variant="secondary" size="sm" onClick={() => setIssueModalType('ITEM_OUT_OF_STOCK')}>
              Item out of stock
            </ErButton>
            <ErButton variant="warning" size="sm" onClick={() => setIssueModalType('RECIPIENT_UNREACHABLE')}>
              Recipient unreachable
            </ErButton>
          </div>
        </ErCard>
      )}

      {/* Quick Issue Modal */}
      <ErModal
        open={Boolean(issueModalType)}
        title="Report runner issue"
        subtitle="The student will be notified immediately on their live tracking page."
        onClose={() => setIssueModalType(null)}
      >
        <form onSubmit={handleReportQuickIssue} className="space-y-4">
          <ErFormField id="issue-notes" label="Additional note (optional)">
            <ErTextarea
              id="issue-notes"
              value={issueNotes}
              onChange={(e) => setIssueNotes(e.target.value)}
              placeholder="e.g. Cafeteria out of jollof rice, fried rice available"
              rows={3}
            />
          </ErFormField>
          <ErButton type="submit" variant="primary" fullWidth isLoading={sendingIssue}>
            Send update
          </ErButton>
        </form>
      </ErModal>
    </div>
  );
}

export default function AcceptedMissionPage() {
  return (
    <RunnerGuard>
      <AcceptedMissionInner />
    </RunnerGuard>
  );
}
