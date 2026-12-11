'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Briefcase, PackageSearch } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { authFetch } from '@/lib/apiClient';
import { useAppStore } from '@/lib/store';
import { formatCurrency } from '@/utils/pricing';
import {
  ErBadge,
  ErBanner,
  ErButton,
  ErCard,
  ErSkeletonListRows,
  mapErrandStatusToBadge,
} from '@/components/er';

interface ErrandTask {
  id: string;
  title: string;
  pickup_location: string;
  delivery_location: string;
  total_fee: number;
  status: string;
  runner_id?: string | null;
  priority?: string;
  eta_minutes?: number | null;
  min_runner_rating?: number;
}

export default function RunnerTasksPage() {
  const router = useRouter();
  const { user } = useAppStore();
  const [assigned, setAssigned] = useState<ErrandTask[]>([]);
  const [available, setAvailable] = useState<ErrandTask[]>([]);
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
        const assignedRes = await authFetch('/api/runner/tasks');
        const assignedJson = await assignedRes.json();
        setAssigned(assignedJson.tasks || []);

        const { data: availData, error: availErr } = await supabase
          .from('errands')
          .select('id, title, pickup_location, delivery_location, total_fee, status, priority, min_runner_rating')
          .eq('status', 'unassigned')
          .order('created_at', { ascending: false });

        if (!availErr) {
          setAvailable(availData || []);
        }
      } catch (err) {
        console.warn('Failed to load runner tasks page', err);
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
          setAssigned((prev) => {
            const copy = [...prev];
            const newItem = payload.new as Partial<ErrandTask> | undefined;
            const oldItem = payload.old as Partial<ErrandTask> | undefined;
            const idToFind = newItem?.id || oldItem?.id;
            if (!idToFind) return copy;
            const idx = copy.findIndex((e) => e.id === idToFind);

            if (payload.eventType === 'DELETE') {
              if (idx > -1) copy.splice(idx, 1);
            } else if (payload.eventType === 'UPDATE') {
              if (idx > -1 && newItem) copy[idx] = newItem as ErrandTask;
              else if (newItem) copy.unshift(newItem as ErrandTask);
            } else if (payload.eventType === 'INSERT') {
              if (newItem) copy.unshift(newItem as ErrandTask);
            }
            return copy;
          });

          const newItemStatus = (payload.new as Partial<ErrandTask> | undefined)?.status;
          const newItemId = (payload.new as Partial<ErrandTask> | undefined)?.id;
          if (newItemStatus === 'unassigned' && newItemId) {
            setAssigned((prev) => prev.filter((t) => t.id !== newItemId));
          }
        },
      )
      .subscribe();

    const availableChannel = supabase
      .channel(`runner_available_${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'errands', filter: 'status.eq.unassigned' },
        (payload) => {
          setAvailable((prev) => {
            const copy = [...prev];
            const newItem = payload.new as Partial<ErrandTask> | undefined;
            const oldItem = payload.old as Partial<ErrandTask> | undefined;
            const id = newItem?.id || oldItem?.id;
            if (!id) return copy;
            const idx = copy.findIndex((e) => e.id === id);

            if (payload.eventType === 'DELETE') {
              if (idx > -1) copy.splice(idx, 1);
            } else if (payload.eventType === 'UPDATE') {
              if (newItem && newItem.status === 'unassigned') {
                if (idx > -1) copy[idx] = newItem as ErrandTask;
                else copy.unshift(newItem as ErrandTask);
              } else if (idx > -1) {
                copy.splice(idx, 1);
              }
            } else if (payload.eventType === 'INSERT') {
              if (newItem) copy.unshift(newItem as ErrandTask);
            }
            return copy;
          });
        },
      )
      .subscribe();

    return () => {
      assignedChannel.unsubscribe();
      availableChannel.unsubscribe();
    };
  }, [user?.id]);

  const accept = async (id: string) => {
    if (!user?.id) return;
    const taskToAccept = available.find((t) => t.id === id);
    if (taskToAccept?.min_runner_rating && taskToAccept.min_runner_rating > 0) {
      if ((user.rating || 0) < taskToAccept.min_runner_rating) {
        setMessage({
          type: 'danger',
          text: `This task requires a runner rating of ${taskToAccept.min_runner_rating}★ or higher.`,
        });
        return;
      }
    }

    setActionLoading(id);
    setMessage(null);
    try {
      const res = await authFetch('/api/errands/accept', {
        method: 'POST',
        body: JSON.stringify({ errandId: id }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMessage({ type: 'danger', text: json.error || 'Could not accept errand' });
        return;
      }
      router.push(`/dashboard/runner/accepted/${id}`);
    } catch {
      setMessage({ type: 'danger', text: 'Failed to accept errand' });
    } finally {
      setActionLoading(null);
    }
  };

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
        setAssigned((prev) => prev.filter((t) => t.id !== id));
        setMessage({ type: 'info', text: 'Errand returned to the campus queue.' });
      }
    } catch {
      setMessage({ type: 'danger', text: 'Failed to decline errand' });
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
          Tasks
        </h1>
        <p className="text-sm text-er-muted">
          Manage your active assignments and claim new UniUyo errands in real time.
        </p>
      </div>

      {message && <ErBanner variant={message.type}>{message.text}</ErBanner>}

      {/* Active Assignments */}
      <ErCard padding="lg" className="space-y-4">
        <h2 className="text-lg font-bold text-er-text">Your active assignments</h2>

        {loading ? (
          <ErSkeletonListRows rows={2} />
        ) : assigned.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <div className="w-10 h-10 rounded-er-control bg-er-done-bg text-er-muted mx-auto flex items-center justify-center">
              <Briefcase className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-bold text-er-text">No active assignments</p>
            <p className="text-xs text-er-muted">Accept an available errand below to start earning.</p>
          </div>
        ) : (
          <div className="divide-y divide-er-divider">
            {assigned.map((t) => {
              const payout = Math.round(Number(t.total_fee || 0) * 0.8);
              return (
                <div
                  key={t.id}
                  className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-4 first:pt-1 last:pb-1"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[15px] font-bold text-er-text">{t.title}</p>
                      <ErBadge status={mapErrandStatusToBadge(t.status)} />
                    </div>
                    <p className="text-xs text-er-muted">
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
                      Open run
                    </ErButton>
                    {t.status !== 'completed' && (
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

      {/* Available Queue */}
      <ErCard padding="lg" className="space-y-4">
        <h2 className="text-lg font-bold text-er-text">Available campus errands</h2>

        {loading ? (
          <ErSkeletonListRows rows={3} />
        ) : available.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <div className="w-10 h-10 rounded-er-control bg-er-done-bg text-er-muted mx-auto flex items-center justify-center">
              <PackageSearch className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-bold text-er-text">Queue is clear</p>
            <p className="text-xs text-er-muted">New student errands will appear here automatically.</p>
          </div>
        ) : (
          <div className="divide-y divide-er-divider">
            {available.map((t) => {
              const payout = Math.round(Number(t.total_fee || 0) * 0.8);
              return (
                <div
                  key={t.id}
                  className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-4 first:pt-1 last:pb-1"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[15px] font-bold text-er-text">{t.title}</p>
                      {(t.priority === 'urgent' || t.priority === 'high') && (
                        <ErBadge status="high_priority" />
                      )}
                    </div>
                    <p className="text-xs text-er-muted">
                      {t.pickup_location} to {t.delivery_location}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-base font-bold text-er-text">
                      {formatCurrency(payout)}
                    </span>
                    <ErButton
                      variant="primary"
                      size="sm"
                      isLoading={actionLoading === t.id}
                      loadingLabel="Accepting…"
                      onClick={() => accept(t.id)}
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
    </div>
  );
}
