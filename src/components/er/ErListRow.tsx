import React from 'react';
import { ErBadge, type ErBadgeStatus } from './ErBadge';
import { ErButton } from './ErButton';

interface ErListRowProps {
  title: string;
  subtitle: string;
  badgeStatus?: ErBadgeStatus;
  badgeLabel?: string;
  amount?: string;
  amountTone?: 'default' | 'positive' | 'negative';
  actionLabel?: string;
  actionVariant?: 'secondary' | 'primary';
  onAction?: () => void;
  extraMeta?: React.ReactNode;
}

const AMOUNT_TONES = {
  default: 'text-er-text',
  positive: 'text-er-green-text',
  negative: 'text-er-text',
};

export function ErListRow({
  title,
  subtitle,
  badgeStatus,
  badgeLabel,
  amount,
  amountTone = 'default',
  actionLabel = 'View details',
  actionVariant = 'secondary',
  onAction,
  extraMeta,
}: ErListRowProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4 py-4 sm:py-5 first:pt-1 last:pb-1 border-b border-er-divider last:border-b-0">
      <div className="min-w-0 space-y-1">
        <p className="text-[16px] font-bold text-er-text break-words">{title}</p>
        <p className="text-[13.5px] text-er-muted break-words">{subtitle}</p>
        {extraMeta && <div className="pt-1">{extraMeta}</div>}
      </div>

      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 sm:gap-5 shrink-0">
        <div className="flex flex-wrap items-center gap-2.5">
          {badgeStatus && <ErBadge status={badgeStatus} label={badgeLabel} />}
          {amount && (
            <span className={`font-mono font-bold text-[15px] whitespace-nowrap ${AMOUNT_TONES[amountTone]}`}>
              {amount}
            </span>
          )}
        </div>
        {onAction && (
          <ErButton variant={actionVariant} size="sm" onClick={onAction} className="shrink-0">
            {actionLabel}
          </ErButton>
        )}
      </div>
    </div>
  );
}
