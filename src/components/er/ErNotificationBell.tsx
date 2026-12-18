'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { authFetch } from '@/lib/apiClient';
import { ErSkeleton } from './ErSkeleton';

interface NotificationRow {
  id: string;
  event_type: string;
  priority?: string;
  title: string;
  body: string;
  related_entity_type?: string | null;
  related_entity_id?: string | null;
  is_read: boolean;
  created_at: string;
}

interface ErNotificationBellProps {
  userId?: string;
  mode: 'requester' | 'runner';
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function resolveNotificationRoute(item: NotificationRow, mode: 'requester' | 'runner'): string | null {
  const entityType = (item.related_entity_type || '').toLowerCase();
  const eventType = (item.event_type || '').toUpperCase();
  const entityId = item.related_entity_id;

  if (
    entityType === 'runner_app' ||
    eventType === 'ACCOUNT_VERIFIED' ||
    eventType === 'VERIFICATION_REJECTED'
  ) {
    return '/dashboard/verify';
  }

  if (entityType === 'errand' && entityId) {
    return mode === 'runner'
      ? `/dashboard/runner/accepted/${entityId}`
      : `/dashboard/user/errand/${entityId}`;
  }

  if (
    entityType === 'wallet' ||
    entityType === 'transaction' ||
    entityType === 'payout' ||
    eventType.includes('PAYMENT') ||
    eventType.includes('PAYOUT') ||
    eventType.includes('REFUND') ||
    eventType.includes('WITHDRAWAL')
  ) {
    return '/dashboard/wallet';
  }

  if (entityType === 'dispute' || eventType.includes('DISPUTE')) {
    return '/dashboard/errands';
  }

  return null;
}

export function ErNotificationBell({ userId, mode }: ErNotificationBellProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [markingAll, setMarkingAll] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);

  const fetchNotifications = useCallback(async (showSpinner = false) => {
    if (!userId) return;
    if (showSpinner) setLoading(true);
    try {
      const res = await authFetch('/api/notifications');
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
        setUnreadCount(typeof data.unreadCount === 'number' ? data.unreadCount : 0);
      }
    } catch {
      // Non-blocking top-bar fetch
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    fetchNotifications(false);

    const channel = supabase
      .channel(`user_notifications_${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_user_id=eq.${userId}`,
        },
        (payload) => {
          const next = payload?.new as NotificationRow | undefined;
          if (!next?.id) return;
          setNotifications((prev) => {
            if (prev.some((n) => n.id === next.id)) return prev;
            return [next, ...prev].slice(0, 25);
          });
          if (!next.is_read) {
            setUnreadCount((c) => c + 1);
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, fetchNotifications]);

  // Close popover on outside click or Escape key
  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleToggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      fetchNotifications(notifications.length === 0);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      const res = await authFetch('/api/notifications', {
        method: 'PATCH',
        body: JSON.stringify({ markAllRead: true }),
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
        setUnreadCount(0);
      }
    } finally {
      setMarkingAll(false);
    }
  };

  const handleItemClick = async (item: NotificationRow) => {
    if (!item.is_read) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      authFetch('/api/notifications', {
        method: 'PATCH',
        body: JSON.stringify({ notificationId: item.id }),
      }).catch(() => {});
    }

    const dest = resolveNotificationRoute(item, mode);
    setOpen(false);
    if (dest) {
      router.push(dest);
    }
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative min-h-[44px] min-w-[44px] md:min-h-[40px] md:min-w-[40px] inline-flex items-center justify-center rounded-er-control border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
      >
        <Bell className="w-[18px] h-[18px]" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--accent)] text-[var(--accent-text)] text-[10px] font-bold font-mono leading-none flex items-center justify-center border-2 border-[var(--page-bg)]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="fixed left-3 right-3 top-[68px] sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-[360px] max-h-[75dvh] rounded-er-card border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)] shadow-[var(--shadow-modal)] flex flex-col overflow-hidden"
          style={{ zIndex: 'var(--z-modal)' }}
        >
          {/* Popover Header */}
          <div className="px-4 py-3 border-b border-[var(--divider)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-er-text">Notifications</h2>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-er-green-soft text-er-green-text text-[11px] font-mono font-bold">
                  {unreadCount}
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markingAll}
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-er-green-text hover:underline disabled:opacity-50 min-h-[32px] px-1.5"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Mark all read
              </button>
            )}
          </div>

          {/* Notification List */}
          <div className="overflow-y-auto divide-y divide-[var(--divider)]">
            {loading ? (
              <div className="p-4 space-y-3">
                <ErSkeleton className="h-12 w-full rounded-er-control" />
                <ErSkeleton className="h-12 w-full rounded-er-control" />
                <ErSkeleton className="h-12 w-full rounded-er-control" />
              </div>
            ) : notifications.length === 0 ? (
              <div className="px-4 py-10 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-er-done-bg text-er-muted mx-auto flex items-center justify-center">
                  <Bell className="w-4 h-4" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold text-er-text">You&apos;re all caught up</p>
                <p className="text-xs text-er-muted">
                  Errand arrivals, verification updates, and escrow alerts will show up here.
                </p>
              </div>
            ) : (
              notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleItemClick(item)}
                  className={[
                    'w-full text-left px-4 py-3 transition-colors hover:bg-er-surface-hover flex items-start gap-3',
                    item.is_read ? '' : 'bg-er-green-soft/35',
                  ].join(' ')}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                      item.is_read ? 'bg-transparent' : 'bg-[var(--accent)]'
                    }`}
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-er-text leading-snug">{item.title}</p>
                      <span
                        suppressHydrationWarning
                        className="text-[11px] font-mono text-er-muted shrink-0"
                      >
                        {formatRelativeTime(item.created_at)}
                      </span>
                    </div>
                    <p className="text-xs text-er-muted leading-relaxed break-words">{item.body}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
