'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { authFetch } from '@/lib/apiClient';
import { useAppStore } from '@/lib/store';
import { formatCurrency } from '@/utils/pricing';
import toast from 'react-hot-toast';
import {
  Clock,
  LayoutGrid,
  Package,
  Printer,
  ShoppingBag,
  Utensils,
  Compass,
  Receipt,
} from 'lucide-react';
import { ErButton, ErCard, ErFormField, ErInput, ErModal, ErSkeleton, ErSkeletonListRows } from '@/components/er';

interface ActiveErrandSummary {
  id: string;
  title: string;
  pickup_location: string;
  delivery_location: string;
  status: string;
  total_fee: number;
  created_at: string;
}

interface RecentLedgerRow {
  id: string;
  operation_type: string;
  amount_kobo: number;
  errand_id?: string | null;
  created_at: string;
}

const SERVICE_SHORTCUTS = [
  { label: 'Cafeteria', href: '/dashboard/errands/new?category=food_delivery', icon: Utensils },
  { label: 'Printing', href: '/dashboard/errands/new?category=academic', icon: Printer },
  { label: 'Queue Wait', href: '/dashboard/errands/new?category=campus_errand', icon: Clock },
  { label: 'Shopping', href: '/dashboard/errands/new?category=personal', icon: ShoppingBag },
  { label: 'Deliveries', href: '/dashboard/errands/new?category=personal', icon: Package },
  { label: 'More', href: '/dashboard/services', icon: LayoutGrid },
];

function formatShortId(id?: string | null): string {
  if (!id) return '#ER-0000';
  return `#ER-${id.slice(0, 4).toUpperCase()}`;
}

function formatRelativeDay(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function UserDashboardContent() {
  const router = useRouter();
  const { user } = useAppStore();

  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [activeErrand, setActiveErrand] = useState<ActiveErrandSummary | null>(null);
  const [recentOps, setRecentOps] = useState<RecentLedgerRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  // Top-up modal state
  const [isTopUpOpen, setIsTopUpOpen] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState<string>('2000');
  const [topUpSubmitting, setTopUpSubmitting] = useState(false);

  useEffect(() => {
    const loadHomeData = async () => {
      setLoading(true);
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser();
        if (!authUser) return;

        const [walletRes, errandRes, opsRes] = await Promise.all([
          supabase.from('wallets').select('balance').eq('user_id', authUser.id).maybeSingle(),
          supabase
            .from('errands')
            .select('id, title, pickup_location, delivery_location, status, total_fee, created_at')
            .eq('requester_id', authUser.id)
            .in('status', ['unassigned', 'assigned', 'in_progress'])
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from('financial_operations')
            .select('id, operation_type, amount_kobo, errand_id, created_at')
            .eq('user_id', authUser.id)
            .order('created_at', { ascending: false })
            .limit(4),
        ]);

        if (walletRes.data) setWalletBalance(Number(walletRes.data.balance || 0));
        if (errandRes.data) setActiveErrand(errandRes.data);
        if (opsRes.data) setRecentOps(opsRes.data);
      } catch (err) {
        console.warn('Home load warning:', err);
      } finally {
        setLoading(false);
      }
    };

    loadHomeData();
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    router.push(q ? `/dashboard/errands/new?q=${encodeURIComponent(q)}` : '/dashboard/errands/new');
  };

  const handleTopUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(topUpAmount);
    if (!numeric || numeric < 100) {
      toast.error('Minimum top-up amount is ₦100');
      return;
    }

    setTopUpSubmitting(true);
    try {
      const res = await authFetch('/api/payments', {
        method: 'POST',
        body: JSON.stringify({ amount: numeric }),
      });
      const result = await res.json();
      if (!res.ok || !result?.data?.authorization_url) {
        throw new Error(result?.error || 'Could not initialize Paystack checkout');
      }
      window.location.href = result.data.authorization_url;
    } catch (err: any) {
      toast.error(err?.message || 'Top-up failed');
      setTopUpSubmitting(false);
    }
  };

  const firstName = (user?.fullName || 'Student').split(' ')[0];

  const getOperationTitle = (op: RecentLedgerRow) => {
    const amount = formatCurrency(Number(op.amount_kobo || 0) / 100);
    switch (op.operation_type) {
      case 'RESERVATION':
        return `Errand funds reserved · ${amount}`;
      case 'REFUND':
        return `Change refunded · ${amount}`;
      case 'FUNDING':
        return `Wallet top-up · ${amount}`;
      case 'SETTLEMENT':
        return 'Errand completed';
      default:
        return `${op.operation_type} · ${amount}`;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Greeting + Green Wallet Hero Card */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-1 min-w-0">
          <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight break-words">
            Welcome back, {firstName}
          </h1>
          <p className="text-[15px] text-er-muted">What do you need done today?</p>
        </div>

        <ErCard
          variant="green"
          padding="md"
          className="flex flex-wrap items-center justify-between gap-4 w-full md:w-auto md:min-w-[300px]"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-er-navy/80">Wallet balance</p>
            <p className="font-mono text-2xl sm:text-[28px] font-bold text-er-navy mt-0.5 leading-tight no-underline">
              {formatCurrency(walletBalance)}
            </p>
          </div>
          <ErButton variant="dark" size="sm" pulseOnce onClick={() => setIsTopUpOpen(true)} className="shrink-0">
            Top up
          </ErButton>
        </ErCard>
      </div>

      {/* Search Bar */}
      <form onSubmit={handleSearchSubmit}>
        <label htmlFor="home-service-search" className="sr-only">
          Search for services
        </label>
        <ErInput
          id="home-service-search"
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search for services"
        />
      </form>

      {/* 6 Service Shortcut Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
        {SERVICE_SHORTCUTS.map((svc) => {
          const Icon = svc.icon;
          return (
            <Link
              key={svc.label}
              href={svc.href}
              className="min-h-[58px] px-3 sm:px-4 rounded-er-card bg-[var(--surface)] border border-[var(--border)] border-t-2 border-t-[var(--accent)] shadow-[var(--shadow-card)] er-tile-lift flex items-center gap-2 sm:gap-2.5 text-sm sm:text-[15px] font-bold text-[var(--text)] hover:border-[var(--accent)] min-w-0"
            >
              <Icon className="w-4 h-4 text-[var(--link)] shrink-0" aria-hidden="true" />
              <span className="truncate">{svc.label}</span>
            </Link>
          );
        })}
      </div>

      {/* Bottom 2-Column Grid: Your active errand + Recent activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Your active errand */}
        <ErCard className="lg:col-span-7 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-bold text-er-text">Your active errand</h2>
            {activeErrand && (
              <Link
                href={`/dashboard/user/errand/${activeErrand.id}`}
                className="text-sm font-semibold text-er-green-text hover:underline"
              >
                View details
              </Link>
            )}
          </div>

          {loading ? (
            <div role="status" aria-label="Loading active errand" className="flex flex-col sm:flex-row items-start gap-4">
              <ErSkeleton className="w-20 h-20 rounded-er-card shrink-0" />
              <div className="flex-1 w-full space-y-2.5">
                <ErSkeleton className="h-5 w-44" />
                <ErSkeleton className="h-3.5 w-64 max-w-full" />
                <ErSkeleton className="h-2 w-full rounded-full" />
                <ErSkeleton className="h-3 w-36" />
              </div>
            </div>
          ) : activeErrand ? (
            <div className="flex flex-col sm:flex-row items-start gap-4">
              <div
                aria-hidden="true"
                className="w-20 h-20 rounded-er-card bg-er-map shrink-0 border border-er-border"
              />
              <div className="flex-1 w-full min-w-0 space-y-2.5">
                <div className="min-w-0">
                  <h3 className="text-[17px] font-bold text-er-text break-words">{activeErrand.title}</h3>
                  <p className="text-sm text-er-muted mt-0.5 break-words">
                    {activeErrand.pickup_location} to {activeErrand.delivery_location} · In progress
                  </p>
                </div>

                <div className="w-full h-2 rounded-full bg-er-border overflow-hidden">
                  <div
                    className="h-full bg-er-green rounded-full transition-all"
                    style={{
                      width:
                        activeErrand.status === 'in_progress'
                          ? '65%'
                          : activeErrand.status === 'assigned'
                          ? '40%'
                          : '20%',
                    }}
                  />
                </div>

                <p className="text-xs font-medium text-er-muted">
                  {activeErrand.status === 'in_progress'
                    ? 'Arriving in about 8 mins'
                    : activeErrand.status === 'assigned'
                    ? 'Runner assigned and heading to pickup'
                    : 'Finding a verified Runner nearby'}
                </p>
              </div>
            </div>
          ) : (
            <div className="py-6 space-y-4">
              <div className="w-10 h-10 rounded-er-control bg-er-done-bg text-er-muted flex items-center justify-center">
                <Compass className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="text-sm text-er-muted">You have no active errands right now.</p>
              <ErButton variant="primary" onClick={() => router.push('/dashboard/errands/new')}>
                New errand
              </ErButton>
            </div>
          )}
        </ErCard>

        {/* Right: Recent activity */}
        <ErCard className="lg:col-span-5 space-y-4">
          <h2 className="text-lg font-bold text-er-text">Recent activity</h2>

          {loading ? (
            <ErSkeletonListRows rows={3} showAction={false} showBadge={false} />
          ) : recentOps.length > 0 ? (
            <ul className="divide-y divide-[var(--divider)]">
              {recentOps.map((op) => (
                <li key={op.id} className="py-3 first:pt-0 last:pb-0 space-y-0.5">
                  <p className="text-[14.5px] font-medium text-er-text">{getOperationTitle(op)}</p>
                  <p className="text-xs text-er-muted">
                    {formatRelativeDay(op.created_at)} · {formatShortId(op.errand_id || op.id)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="py-6 space-y-2">
              <div className="w-9 h-9 rounded-er-control bg-er-done-bg text-er-muted flex items-center justify-center">
                <Receipt className="w-4 h-4" aria-hidden="true" />
              </div>
              <p className="text-sm text-er-muted">No recent wallet or errand activity yet.</p>
            </div>
          )}
        </ErCard>
      </div>

      {/* Top Up Modal */}
      <ErModal
        open={isTopUpOpen}
        title="Top up wallet"
        subtitle="Add funds to your campus wallet via Paystack."
        onClose={() => setIsTopUpOpen(false)}
      >
        <form onSubmit={handleTopUpSubmit} className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[1000, 2000, 5000, 10000].map((amt) => (
              <ErButton
                key={amt}
                variant={Number(topUpAmount) === amt ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setTopUpAmount(String(amt))}
                className="font-mono text-xs px-2"
              >
                {formatCurrency(amt)}
              </ErButton>
            ))}
          </div>

          <ErFormField id="home-topup-amount" label="Amount (₦)" required>
            <ErInput
              id="home-topup-amount"
              type="number"
              min={100}
              step={100}
              mono
              value={topUpAmount}
              onChange={(e) => setTopUpAmount(e.target.value)}
              placeholder="2000"
              required
            />
          </ErFormField>

          <div className="flex flex-col gap-2.5 pt-1">
            <ErButton type="submit" variant="primary" fullWidth isLoading={topUpSubmitting}>
              Continue to Paystack ({formatCurrency(Number(topUpAmount || 0))})
            </ErButton>
            <ErButton variant="secondary" fullWidth onClick={() => setIsTopUpOpen(false)}>
              Cancel
            </ErButton>
          </div>
        </form>
      </ErModal>
    </div>
  );
}
