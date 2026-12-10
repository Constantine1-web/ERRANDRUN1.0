import React from 'react';

export type ErBadgeStatus =
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'high_priority'
  | 'pending'
  | 'neutral';

interface ErBadgeProps {
  status: ErBadgeStatus;
  label?: string;
  className?: string;
}

const STATUS_STYLES: Record<ErBadgeStatus, { bg: string; text: string; defaultLabel: string }> = {
  in_progress: {
    bg: 'bg-er-green-soft',
    text: 'text-er-green-text',
    defaultLabel: 'In progress',
  },
  completed: {
    bg: 'bg-er-done-bg',
    text: 'text-er-done-text',
    defaultLabel: 'Completed',
  },
  cancelled: {
    bg: 'bg-er-danger-soft',
    text: 'text-er-danger-text',
    defaultLabel: 'Cancelled',
  },
  high_priority: {
    bg: 'bg-er-danger-soft',
    text: 'text-er-danger-text',
    defaultLabel: 'High priority',
  },
  pending: {
    bg: 'bg-er-gold-soft',
    text: 'text-er-gold-text',
    defaultLabel: 'Pending',
  },
  neutral: {
    bg: 'bg-er-done-bg',
    text: 'text-er-muted',
    defaultLabel: 'Info',
  },
};

export function mapErrandStatusToBadge(status: string): ErBadgeStatus {
  if (status === 'completed') return 'completed';
  if (status === 'cancelled' || status === 'disputed') return 'cancelled';
  return 'in_progress';
}

export function ErBadge({ status, label, className = '' }: ErBadgeProps) {
  const style = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center px-3 py-1 rounded-er-badge text-xs font-semibold whitespace-nowrap ${style.bg} ${style.text} ${className}`}
    >
      {label ?? style.defaultLabel}
    </span>
  );
}
