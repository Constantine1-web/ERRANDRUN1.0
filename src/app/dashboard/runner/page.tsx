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
  ErModal,
} from '@/components/er';

interface AvailableErrand {
  id: string;
  title: string;
  pickup_location: string;
  delivery_location: string;
  total_fee: number;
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

      const [profileRes, walletRes, openRes, activeRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('runner_status, rating, total_errands')
          .eq('id', user.id)
          .maybeSingle(),
        supabase
          .from('wallets')
          .select('balance, total_earned')
          .eq('user_id', user.id)
          .maybeSingle(),
        supabase
          .from('errands')
          .select('id, title, pickup_location, delivery_location, total_fee, priority')
          .eq('status', 'unassigned')
          .neq('requester_id', user.id)
          .order('created_at', { ascending: false })
          .limit(10),
        supabase
          .from('errands')
          .select('runner_amount')
          .eq('runner_id', user.id)
          .in('status', ['assigned', 'in_progress']),
      ]);

      if (profileRes.data) {
        setOnDuty(profileRes.data.runner_status !== 'offline');
        setRating(Number(profileRes.data.rating || 5));
        setCompletedCount(Number(profileRes.data.total_errands || 0));
      }
      if (walletRes.data) {
        setAvailableBalance(Number(walletRes.data.balance || 0));
        setTotalEarnings(Number(walletRes.data.total_earned || 0));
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
      if (!res.ok || !data.success) throw new Error(data?.error || 'Could not accept errand');
      toast.success('Errand accepted!');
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
            <p className="text-xs font-medium text-er-navy-muted">Available balance</p>
            <p className="font-mono text-3xl sm:text-[34px] font-bold text-er-inverse mt-2">
              {formatCurrency(availableBalance)}
            </p>
          </div>
          <ErButton variant="primary" size="sm" onClick={() => setWithdrawOpen(true)}>
            Withdraw
          </ErButton>
        </ErCard>

        <ErCard padding="lg">
          <p className="text-xs font-medium text-er-muted">Total earnings</p>
          <p className="font-mono text-3xl sm:text-[34px] font-bold text-er-text mt-2">
            {formatCurrency(totalEarnings)}
          </p>
        </ErCard>

        <ErCard padding="lg">
          <p className="text-xs font-medium text-er-muted">Pending escrow</p>
          <p className="font-mono text-3xl sm:text-[34px] font-bold text-er-text mt-2">
            {formatCurrency(pendingEscrow)}
          </p>
        </ErCard>
      </div>

      {/* Bottom 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Available Errands */}
        <ErCard padding="lg" className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-bold text-er-text">Available errands</h2>
            <Link href="/dashboard/runner/tasks" className="text-sm font-semibold text-er-green-text hover:underline">
              See all
            </Link>
          </div>

          {loading ? (
            <p className="text-sm text-er-muted py-6">Looking for available errands...</p>
          ) : availableErrands.length === 0 ? (
            <p className="text-sm text-er-muted py-6">No unassigned errands available right now.</p>
          ) : (
            <div>
              {availableErrands.map((item) => {
                const payout = Math.round(Number(item.total_fee || 0) * 0.8);
                return (
                  <div
                    key={item.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-5 first:pt-1 last:pb-1 border-b border-er-divider last:border-b-0"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <p className="text-[16px] font-bold text-er-text">{item.title}</p>
                      <p className="text-xs sm:text-sm text-er-muted">
                        {item.pickup_location} to {item.delivery_location}
                      </p>
                      {(item.priority === 'urgent' || item.priority === 'high') && (
                        <ErBadge status="high_priority" />
                      )}
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <span className="font-mono font-bold text-lg text-er-text">
                        {formatCurrency(payout)}
                      </span>
                      <ErButton
                        variant="primary"
                        size="sm"
                        isLoading={acceptingId === item.id}
                        onClick={() => handleAccept(item.id)}
                      >
                        Accept
                      </ErButton>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ErCard>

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
