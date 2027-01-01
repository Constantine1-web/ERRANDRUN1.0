'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { authFetch } from '@/lib/apiClient';
import { RunnerGuard } from '@/components/guards/RunnerGuard';
import { formatCurrency } from '@/utils/pricing';
import toast from 'react-hot-toast';
import {
  ErBadge,
  ErBanner,
  ErButton,
  ErCard,
  ErFormField,
  ErInput,
  ErListingCard,
  ErModal,
  ErSkeletonListRows,
} from '@/components/er';

interface AvailableErrand {
  id: string;
  title: string;
  pickup_location: string;
  delivery_location: string;
  total_fee: number;
  runner_amount?: number | null;
  priority: string;
  distance_km?: number;
}

function RunnerDashboardInner() {
  const router = useRouter();

  const [onDuty, setOnDuty] = useState(true);
  const [togglingDuty, setTogglingDuty] = useState(false);
  const [availableBalance, setAvailableBalance] = useState(0);
  const [totalEarnings, setTotalEarnings] = useState(0);
  const [pendingEscrow, setPendingEscrow] = useState(0);
  const [rating, setRating] = useState(4.8);
  const [completedCount, setCompletedCount] = useState(0);
  const [availableErrands, setAvailableErrands] = useState<AvailableErrand[]>([]);
  const [loading, setLoading] = useState(true);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  // Withdraw modal
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);

  const loadRunnerData = async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const [profileRes, summaryRes, openRes, activeRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('runner_status, rating, total_errands')
          .eq('id', user.id)
          .maybeSingle(),
        authFetch('/api/wallet/summary').then((r) => r.json()).catch(() => null),
        supabase
          .from('errands')
          .select('id, title, pickup_location, delivery_location, total_fee, runner_amount, priority')
          .eq('status', 'unassigned')
          .neq('requester_id', user.id)
          .order('created_at', { ascending: false })
          .limit(10),
        supabase
          .from('errands')
          .select('runner_amount')
          .eq('runner_id', user.id)
          .in('status', ['assigned', 'in_progress', 'arrived']),
      ]);

      if (profileRes.data) {
        setOnDuty(profileRes.data.runner_status !== 'offline');
        setRating(Number(profileRes.data.rating || 5));
        setCompletedCount(Number(profileRes.data.total_errands || 0));
      }
      if (summaryRes?.success && summaryRes.wallet) {
        setAvailableBalance(Number(summaryRes.wallet.balance || 0));
        setTotalEarnings(Number(summaryRes.wallet.total_earned || 0));
      }
      if (openRes.data) setAvailableErrands(openRes.data);
      if (activeRes.data) {
        const sum = activeRes.data.reduce((acc, row) => acc + Number(row.runner_amount || 0), 0);
        setPendingEscrow(sum);
      }
    } catch (err) {
      console.warn('Runner dashboard load warning:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRunnerData();

    const channel = supabase
      .channel('runner_available_errands')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'errands' }, () => {
        loadRunnerData();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const handleToggleDuty = async () => {
    setTogglingDuty(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const next = onDuty ? 'offline' : 'online';
      const { error } = await supabase.from('profiles').update({ runner_status: next }).eq('id', user.id);
      if (error) throw error;
      setOnDuty(!onDuty);
      toast.success(next === 'online' ? 'You are now on duty' : 'You are now offline');
    } catch (err: any) {
      toast.error(err?.message || 'Could not update duty status');
    } finally {
      setTogglingDuty(false);
    }
  };

  const handleAccept = async (errandId: string) => {
    if (!onDuty) {
      toast.error('Switch to On duty before accepting errands.');
      return;
    }
    setAcceptingId(errandId);
    try {
      const res = await authFetch('/api/errands/accept', {
        method: 'POST',
        body: JSON.stringify({ errandId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        if (res.status === 409) {
          toast.error(data?.error || 'Another runner just claimed this errand.');
          loadRunnerData();
          return;
        }
        throw new Error(data?.error || 'Could not accept errand');
      }
      window.dispatchEvent(new Event('er-active-errands-refresh'));
      toast.success('Errand accepted! Live GPS sharing is active.');
      router.push(`/dashboard/runner/accepted/${errandId}`);
    } catch (err: any) {
      toast.error(err?.message || 'Accept failed');
    } finally {
      setAcceptingId(null);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(withdrawAmount);
    if (!numeric || numeric < 2000) {
      toast.error('Minimum withdrawal is ₦2,000');
      return;
    }
    setWithdrawing(true);
    try {
      const res = await authFetch('/api/wallet/withdraw', {
        method: 'POST',
        body: JSON.stringify({ amount: numeric }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data?.error || 'Withdrawal failed');
      toast.success('Withdrawal request submitted');
      setWithdrawOpen(false);
      setWithdrawAmount('');
      loadRunnerData();
    } catch (err: any) {
      toast.error(err?.message || 'Could not process withdrawal');
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
          Dashboard
        </h1>
        <button
          type="button"
          disabled={togglingDuty}
          onClick={handleToggleDuty}
          className={`min-h-[44px] px-3 inline-flex items-center gap-2 text-sm font-semibold rounded-er-control ${
            onDuty ? 'text-er-green-text' : 'text-er-muted'
          }`}
        >
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-full ${onDuty ? 'bg-er-green' : 'bg-er-subtle'}`}
          />
          {onDuty ? 'On duty' : 'Offline'}
        </button>
      </div>

      {/* 3-Column KPI Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ErCard variant="navy" padding="lg" className="space-y-4">
          <div>
            <p className="text-xs font-medium text-[var(--featured-muted)]">Available balance</p>
            <p className="font-mono text-3xl sm:text-[34px] font-bold text-[var(--featured-text)] mt-2">
              {formatCurrency(availableBalance)}
            </p>
          </div>
          <ErButton variant="primary" size="sm" onClick={() => setWithdrawOpen(true)}>
            Withdraw
          </ErButton>
        </ErCard>

        <ErListingCard
          eyebrow="EARNINGS"
          title="Total earnings"
          drawing="runner"
          accent="emerald"
          padding="lg"
        >
          <p className="font-mono text-3xl sm:text-[34px] font-bold text-er-text">
            {formatCurrency(totalEarnings)}
          </p>
        </ErListingCard>

        <ErListingCard
          eyebrow="ESCROW"
          title="Pending escrow"
          drawing="clock"
          accent="amber"
          padding="lg"
        >
          <p className="font-mono text-3xl sm:text-[34px] font-bold text-er-text">
            {formatCurrency(pendingEscrow)}
          </p>
        </ErListingCard>
      </div>

      {/* Bottom 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Available Errands */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-bold text-er-text">Available errands</h2>
            <Link href="/dashboard/runner/tasks" className="text-sm font-semibold text-er-green-text hover:underline">
              My Errands
            </Link>
          </div>

          {loading ? (
            <ErCard padding="lg">
              <ErSkeletonListRows rows={3} />
            </ErCard>
          ) : availableErrands.length === 0 ? (
            <ErCard padding="lg">
              <p className="text-sm text-er-muted py-4">No unassigned errands available right now.</p>
            </ErCard>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {availableErrands.map((item) => {
                const storedPayout = Number(item.runner_amount || 0);
                const payout = storedPayout > 0 ? storedPayout : Math.round(Number(item.total_fee || 0) * 0.8);
                const isUrgent = item.priority === 'urgent' || item.priority === 'high';
                return (
                  <ErListingCard
                    key={item.id}
                    eyebrow={isUrgent ? 'HIGH PRIORITY' : 'OPEN ERRAND'}
                    title={item.title}
                    description={`${item.pickup_location} to ${item.delivery_location}`}
                    drawing="delivery"
                    accent={isUrgent ? 'coral' : 'emerald'}
                    footer={
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          {isUrgent && <ErBadge status="high_priority" />}
                          <span className="font-mono font-bold text-base text-er-text">
                            {formatCurrency(payout)}
                          </span>
                        </div>
                        <ErButton
                          variant="primary"
                          size="sm"
                          isLoading={acceptingId === item.id}
                          onClick={() => handleAccept(item.id)}
                        >
                          Accept
                        </ErButton>
                      </>
                    }
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* Your Reputation */}
        <ErCard padding="lg" className="lg:col-span-4 space-y-4">
          <h2 className="text-lg font-bold text-er-text">Your reputation</h2>
          <div className="space-y-1">
            <p className="text-er-text">
              <span className="text-4xl font-bold tracking-tight">{rating.toFixed(1)}</span>{' '}
              <span className="text-sm text-er-muted">out of 5</span>
            </p>
            <p className="text-sm text-er-muted">{completedCount} completed errands</p>
          </div>
          <ErBanner variant="highlight">
            <span className="font-bold">Top Runner</span> this week
          </ErBanner>
        </ErCard>
      </div>

      {/* Withdraw Modal */}
      <ErModal
        open={withdrawOpen}
        title="Withdraw earnings"
        subtitle={`Available balance: ${formatCurrency(availableBalance)}`}
        onClose={() => setWithdrawOpen(false)}
      >
        <form onSubmit={handleWithdraw} className="space-y-4">
          <ErFormField id="runner-withdraw-amt" label="Amount (₦)" hint="Minimum withdrawal is ₦2,000." required>
            <ErInput
              id="runner-withdraw-amt"
              type="number"
              min={2000}
              max={availableBalance}
              step={500}
              mono
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              placeholder="2000"
              required
            />
          </ErFormField>
          <ErButton type="submit" variant="primary" fullWidth isLoading={withdrawing}>
            Confirm withdrawal
          </ErButton>
        </form>
      </ErModal>
    </div>
  );
}

export default function RunnerOpportunityRadar() {
  return (
    <RunnerGuard>
      <RunnerDashboardInner />
    </RunnerGuard>
  );
}
