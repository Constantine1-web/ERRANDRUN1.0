'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Briefcase, Navigation } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { authFetch } from '@/lib/apiClient';
import { useAppStore } from '@/lib/store';
import { formatCurrency } from '@/utils/pricing';
import {
  ErBadge,
  ErBanner,
  ErButton,
  ErCard,
  ErFilterTabs,
  ErSkeletonListRows,
  mapErrandStatusToBadge,
} from '@/components/er';

type RunnerErrandFilter = 'active' | 'completed' | 'cancelled' | 'all';

interface RunnerErrand {
  id: string;
  title: string;
  pickup_location: string;
  delivery_location: string;
  total_fee: number;
  runner_amount?: number;
  status: string;
  runner_id?: string | null;
  created_at?: string;
  arrived_at?: string | null;
}

const FILTER_OPTIONS: { value: RunnerErrandFilter; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'all', label: 'All' },
];

function formatRunnerStatusLabel(status: string): string {
  switch (status) {
    case 'assigned':
      return 'Accepted';
    case 'in_progress':
      return 'In progress';
    case 'arrived':
      return 'Arrived · Awaiting PIN';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    case 'disputed':
      return 'Disputed';
    default:
      return status;
  }
}

export default function RunnerMyErrandsPage() {
  const router = useRouter();
  const { user } = useAppStore();
  const [errands, setErrands] = useState<RunnerErrand[]>([]);
  const [filter, setFilter] = useState<RunnerErrandFilter>('active');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'info' | 'danger'; text: string } | null>(null);

  useEffect(() => {
    const load = async () => {
      if (!user?.id) {
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const res = await authFetch('/api/runner/tasks?status=all');
        const json = await res.json();
        setErrands(json.tasks || []);
      } catch (err) {
        console.warn('Failed to load My Errands page', err);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [user]);

  useEffect(() => {
    if (!user?.id) return;

    const assignedChannel = supabase
      .channel(`runner_assigned_${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'errands', filter: `runner_id.eq.${user.id}` },
        (payload) => {
          const newItem = payload.new as Partial<RunnerErrand> | undefined;
          const oldItem = payload.old as Partial<RunnerErrand> | undefined;
          const idToFind = newItem?.id || oldItem?.id;
          if (!idToFind) return;

          setErrands((prev) => {
            const copy = [...prev];
            const idx = copy.findIndex((e) => e.id === idToFind);

            if (payload.eventType === 'DELETE' || newItem?.status === 'unassigned') {
              if (idx > -1) copy.splice(idx, 1);
            } else if (payload.eventType === 'UPDATE' && newItem) {
              if (idx > -1) copy[idx] = { ...copy[idx], ...newItem } as RunnerErrand;
              else copy.unshift(newItem as RunnerErrand);
            } else if (payload.eventType === 'INSERT' && newItem) {
              copy.unshift(newItem as RunnerErrand);
            }
            return copy;
          });
        },
      )
      .subscribe();

    return () => {
      assignedChannel.unsubscribe();
    };
  }, [user?.id]);

  const decline = async (id: string) => {
    if (!user?.id) return;
    setActionLoading(id);
    setMessage(null);
    try {
      const res = await authFetch('/api/errands/decline', {
        method: 'POST',
        body: JSON.stringify({ errandId: id }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMessage({ type: 'danger', text: json.error || 'Could not decline errand' });
      } else {
        setErrands((prev) => prev.filter((t) => t.id !== id));
        setMessage({ type: 'info', text: 'Errand returned to Available Errands.' });
      }
    } catch {
      setMessage({ type: 'danger', text: 'Failed to decline errand' });
    } finally {
      setActionLoading(null);
    }
  };

  const filteredErrands = useMemo(() => {
    return errands.filter((item) => {
      if (filter === 'active') return ['assigned', 'in_progress', 'arrived'].includes(item.status);
      if (filter === 'completed') return item.status === 'completed';
      if (filter === 'cancelled') return ['cancelled', 'disputed'].includes(item.status);
      return true;
    });
  }, [errands, filter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
            My Errands
          </h1>
          <p className="text-sm text-er-muted">
            Errands assigned to you across active delivery, arrival confirmation, and completed payouts.
          </p>
        </div>
        <ErButton variant="primary" onClick={() => router.push('/dashboard/runner')}>
          Available Errands
        </ErButton>
      </div>

      {message && <ErBanner variant={message.type}>{message.text}</ErBanner>}

      <ErFilterTabs
        options={FILTER_OPTIONS}
        value={filter}
        onChange={setFilter}
        ariaLabel="Filter my errands by status"
      />

      <ErCard padding="lg" className="space-y-4">
        {loading ? (
          <ErSkeletonListRows rows={3} />
        ) : filteredErrands.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <div className="w-10 h-10 rounded-er-control bg-er-done-bg text-er-muted mx-auto flex items-center justify-center">
              <Briefcase className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-bold text-er-text">
              {filter === 'active' ? 'No active errands assigned' : `No ${filter} errands`}
            </p>
            <p className="text-xs text-er-muted">
              Accept an errand from Available Errands to start earning.
            </p>
            <div className="pt-1">
              <ErButton variant="secondary" size="sm" onClick={() => router.push('/dashboard/runner')}>
                Browse Available Errands
              </ErButton>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-er-divider">
            {filteredErrands.map((t) => {
              const payout = Number(t.runner_amount || Math.round(Number(t.total_fee || 0) * 0.8));
              const isActiveRun = ['assigned', 'in_progress', 'arrived'].includes(t.status);
              return (
                <div
                  key={t.id}
                  className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-4 first:pt-1 last:pb-1"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[15px] font-bold text-er-text break-words">{t.title}</p>
                      <ErBadge
                        status={mapErrandStatusToBadge(t.status)}
                        label={formatRunnerStatusLabel(t.status)}
                      />
                    </div>
                    <p className="text-xs text-er-muted break-words">
                      {t.pickup_location} to {t.delivery_location}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <span className="font-mono text-base font-bold text-er-text mr-1">
                      {formatCurrency(payout)}
                    </span>
                    <ErButton
                      variant="primary"
                      size="sm"
                      onClick={() => router.push(`/dashboard/runner/accepted/${t.id}`)}
                    >
                      {isActiveRun ? 'Open run' : 'View details'}
                    </ErButton>
                    {isActiveRun && (
                      <ErButton
                        variant="secondary"
                        size="sm"
                        onClick={() => router.push(`/dashboard/runner/track/${t.id}`)}
                      >
                        <Navigation className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                        Live GPS
                      </ErButton>
                    )}
                    {(t.status === 'assigned' || t.status === 'in_progress') && (
                      <ErButton
                        variant="danger-outline"
                        size="sm"
                        isLoading={actionLoading === t.id}
                        onClick={() => decline(t.id)}
                      >
                        Decline
                      </ErButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </ErCard>
    </div>
  );
}
