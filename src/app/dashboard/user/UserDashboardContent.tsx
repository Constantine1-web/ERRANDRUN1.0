'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { authFetch } from '@/lib/apiClient';
import { useAppStore } from '@/lib/store';
import { Compass, Receipt } from 'lucide-react';
import {
  ErButton,
  ErCard,
  ErInput,
  ErListingCard,
  ErSkeleton,
  ErSkeletonListRows,
  type ErAccentBarTone,
  type ErIllustrationName,
} from '@/components/er';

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

const SERVICE_SHORTCUTS: {
  label: string;
  desc: string;
  href: string;
  illustration: ErIllustrationName;
  accentBar: ErAccentBarTone;
}[] = [
  { label: 'Cafeteria', desc: 'Meals & drinks to your hostel', href: '/dashboard/errands/new?category=food_delivery', illustration: 'cafeteria', accentBar: 'cafeteria' },
  { label: 'Printing', desc: 'Handouts, binding & copies', href: '/dashboard/errands/new?category=academic', illustration: 'printing', accentBar: 'printing' },
  { label: 'Queue Wait', desc: 'Bank & clearance stand-in', href: '/dashboard/errands/new?category=campus_errand', illustration: 'queue', accentBar: 'queue' },
  { label: 'Shopping', desc: 'Campus market & essentials', href: '/dashboard/errands/new?category=personal', illustration: 'shopping', accentBar: 'shopping' },
  { label: 'Deliveries', desc: 'Parcels & gate pickups', href: '/dashboard/errands/new?category=personal', illustration: 'delivery', accentBar: 'delivery' },
  { label: 'More', desc: 'All UniUyo errand types', href: '/dashboard/services', illustration: 'more', accentBar: 'more' },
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

  const [activeErrand, setActiveErrand] = useState<ActiveErrandSummary | null>(null);
  const [recentOps, setRecentOps] = useState<RecentLedgerRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadHomeData = async () => {
      setLoading(true);
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser();
        if (!authUser) return;

        const [summaryRes, errandRes] = await Promise.all([
          authFetch('/api/wallet/summary').then((r) => r.json()).catch(() => null),
          supabase
            .from('errands')
            .select('id, title, pickup_location, delivery_location, status, total_fee, created_at')
            .eq('requester_id', authUser.id)
            .in('status', ['unassigned', 'assigned', 'in_progress', 'arrived'])
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        if (summaryRes?.success && Array.isArray(summaryRes.operations)) {
          setRecentOps(summaryRes.operations.slice(0, 4));
        }
        if (errandRes.data) setActiveErrand(errandRes.data);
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

  const firstName = (user?.fullName || 'Student').split(' ')[0];

  const formatAmount = (kobo: number) =>
    new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 0,
    }).format(kobo / 100);

  const getOperationTitle = (op: RecentLedgerRow) => {
    const amount = formatAmount(Number(op.amount_kobo || 0));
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
      {/* Top Greeting (Wallet balance & top-up consolidated under /dashboard/wallet) */}
      <div className="space-y-1 min-w-0">
        <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight break-words">
          Welcome back, {firstName}
        </h1>
        <p className="text-[15px] text-er-muted">What do you need done today?</p>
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

      {/* 6 Illustrated Service Shortcut Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-4">
        {SERVICE_SHORTCUTS.map((svc) => (
          <ErListingCard
            key={svc.label}
            title={svc.label}
            description={svc.desc}
            illustration={svc.illustration}
            accentBar={svc.accentBar}
            href={svc.href}
            compact
          />
        ))}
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
                    {activeErrand.pickup_location} to {activeErrand.delivery_location} ·{' '}
                    {activeErrand.status === 'arrived' ? 'Runner arrived' : 'In progress'}
                  </p>
                </div>

                <div className="w-full h-2 rounded-full bg-er-border overflow-hidden">
                  <div
                    className="h-full bg-er-green rounded-full transition-all"
                    style={{
                      width:
                        activeErrand.status === 'arrived'
                          ? '90%'
                          : activeErrand.status === 'in_progress'
                          ? '65%'
                          : activeErrand.status === 'assigned'
                          ? '40%'
                          : '20%',
                    }}
                  />
                </div>

                <p className="text-xs font-medium text-er-muted">
                  {activeErrand.status === 'arrived'
                    ? 'Runner has arrived at drop-off · Open details to confirm'
                    : activeErrand.status === 'in_progress'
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
    </div>
  );
}
