'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ClipboardList } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { formatCurrency } from '@/utils/pricing';
import {
  ErBadge,
  ErButton,
  ErCard,
  ErFilterTabs,
  ErInput,
  ErListingCard,
  ErSkeletonListRows,
  mapErrandStatusToBadge,
  type CardAccentTone,
  type MiniDrawingName,
} from '@/components/er';

type ActivityFilter = 'all' | 'active' | 'completed' | 'cancelled';

interface ErrandRow {
  id: string;
  title: string;
  category?: string;
  pickup_location: string;
  delivery_location: string;
  status: string;
  total_fee: number;
  item_budget?: number;
  created_at: string;
}

function getErrandVisuals(category?: string, status?: string): { drawing: MiniDrawingName; accent: CardAccentTone } {
  const accent: CardAccentTone =
    status === 'completed'
      ? 'teal'
      : status === 'cancelled' || status === 'disputed'
      ? 'danger'
      : status === 'arrived' || status === 'in_progress'
      ? 'emerald'
      : 'amber';

  switch (category) {
    case 'food_delivery':
      return { drawing: 'cafeteria', accent };
    case 'academic':
      return { drawing: 'printing', accent };
    case 'campus_errand':
      return { drawing: 'queue', accent };
    case 'personal':
      return { drawing: 'shopping', accent };
    case 'custom':
      return { drawing: 'admin', accent };
    default:
      return { drawing: 'delivery', accent };
  }
}

const FILTER_OPTIONS: { value: ActivityFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

function formatErrandCode(id: string): string {
  return `#ER-${id.slice(0, 4).toUpperCase()}`;
}

function formatActivityDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return `Today ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}`;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function ErrandsActivityPage() {
  const router = useRouter();
  const [errands, setErrands] = useState<ErrandRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const fetchErrands = async () => {
      setLoading(true);
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const { data, error } = await supabase
          .from('errands')
          .select('id, title, category, pickup_location, delivery_location, status, total_fee, item_budget, created_at')
          .eq('requester_id', user.id)
          .order('created_at', { ascending: false });

        if (!error && data) {
          setErrands(data);
        }
      } catch (err) {
        console.warn('Activity load warning:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchErrands();
  }, []);

  const filteredErrands = useMemo(() => {
    const q = search.trim().toLowerCase();
    return errands.filter((item) => {
      if (filter === 'active' && !['payment_pending', 'unassigned', 'assigned', 'in_progress', 'arrived'].includes(item.status)) {
        return false;
      }
      if (filter === 'completed' && item.status !== 'completed') return false;
      if (filter === 'cancelled' && !['cancelled', 'disputed'].includes(item.status)) return false;

      if (!q) return true;
      const code = formatErrandCode(item.id).toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        code.includes(q) ||
        item.pickup_location.toLowerCase().includes(q) ||
        item.delivery_location.toLowerCase().includes(q)
      );
    });
  }, [errands, filter, search]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
          Activity
        </h1>
        <ErButton variant="primary" onClick={() => router.push('/dashboard/errands/new')}>
          New errand
        </ErButton>
      </div>

      {/* Filter Pills + Search */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <ErFilterTabs
          options={FILTER_OPTIONS}
          value={filter}
          onChange={setFilter}
          ariaLabel="Filter errands by status"
        />
        <div className="flex-1">
          <label htmlFor="activity-search" className="sr-only">
            Search title or errand number
          </label>
          <ErInput
            id="activity-search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title or errand number"
          />
        </div>
      </div>

      {/* Errands Card Listing */}
      {loading ? (
        <ErCard padding="md">
          <ErSkeletonListRows rows={4} />
        </ErCard>
      ) : filteredErrands.length === 0 ? (
        <ErCard padding="lg" className="py-12 text-center space-y-4">
          <div className="w-11 h-11 rounded-er-control bg-er-done-bg text-er-muted mx-auto flex items-center justify-center">
            <ClipboardList className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-base font-bold text-er-text">No errands found</p>
          <p className="text-sm text-er-muted">
            {search ? 'Try searching with a different title or errand number.' : 'You have not posted any errands in this view yet.'}
          </p>
          {!search && (
            <ErButton variant="primary" onClick={() => router.push('/dashboard/errands/new')}>
              New errand
            </ErButton>
          )}
        </ErCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredErrands.map((errand) => {
            const totalHeld = Number(errand.total_fee || 0) + Number(errand.item_budget || 0);
            const { drawing, accent } = getErrandVisuals(errand.category, errand.status);
            return (
              <ErListingCard
                key={errand.id}
                eyebrow={`${formatErrandCode(errand.id)} · ${formatActivityDate(errand.created_at)}`}
                title={errand.title}
                description={`${errand.pickup_location} to ${errand.delivery_location}`}
                drawing={drawing}
                accent={accent}
                footer={
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <ErBadge
                        status={mapErrandStatusToBadge(errand.status)}
                        label={errand.status === 'arrived' ? 'Runner arrived' : undefined}
                      />
                      <span className="font-mono font-bold text-sm text-er-text whitespace-nowrap">
                        {formatCurrency(totalHeld)}
                      </span>
                    </div>
                    <ErButton
                      variant="secondary"
                      size="sm"
                      onClick={() => router.push(`/dashboard/user/errand/${errand.id}`)}
                    >
                      View details
                    </ErButton>
                  </>
                }
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
