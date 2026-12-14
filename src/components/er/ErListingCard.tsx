import React from 'react';
import Link from 'next/link';
import {
  ErCardIllustration,
  type ErAccentBarTone,
  type ErIllustrationName,
} from './ErCardIllustration';

const BAR_VARS: Record<ErAccentBarTone, string> = {
  cafeteria: 'var(--bar-cafeteria)',
  printing: 'var(--bar-printing)',
  queue: 'var(--bar-queue)',
  shopping: 'var(--bar-shopping)',
  delivery: 'var(--bar-delivery)',
  admin: 'var(--bar-admin)',
  more: 'var(--bar-more)',
  completed: 'var(--bar-completed)',
  cancelled: 'var(--bar-cancelled)',
};

export interface ErListingCardProps {
  title: string;
  description: string;
  illustration: ErIllustrationName;
  accentBar?: ErAccentBarTone;
  eyebrow?: string;
  href?: string;
  compact?: boolean;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Editorial illustrated listing card:
 * Elevated rounded surface, Title-left + custom line-art drawing top-right,
 * clean description/metadata body, and inset colored bottom accent bar.
 */
export function ErListingCard({
  title,
  description,
  illustration,
  accentBar = 'queue',
  eyebrow,
  href,
  compact = false,
  className = '',
  children,
}: ErListingCardProps) {
  const baseClass = [
    'group relative rounded-[18px] bg-[var(--surface)] border border-[var(--border)]',
    'shadow-[var(--shadow-listing-card)] flex flex-col justify-between min-w-0',
    compact ? 'p-4 gap-3' : 'p-5 gap-4',
    href
      ? 'er-tile-lift hover:shadow-[var(--shadow-listing-card-hover)] hover:border-[var(--accent)] transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]'
      : 'transition-shadow hover:shadow-[var(--shadow-listing-card-hover)]',
    className,
  ].join(' ');

  const content = (
    <>
      {/* Top Row: Title Left + Tiny Drawing Right */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5 pt-0.5">
          {eyebrow && (
            <span className="block font-mono text-[11px] font-medium tracking-wider uppercase text-er-muted">
              {eyebrow}
            </span>
          )}
          <h3
            className={[
              'font-bold tracking-tight text-er-text leading-snug break-words',
              compact ? 'text-[14px] sm:text-[15px]' : 'text-[16px]',
            ].join(' ')}
          >
            {title}
          </h3>
        </div>

        <div className="text-er-muted group-hover:text-er-text transition-colors shrink-0">
          <ErCardIllustration name={illustration} className={compact ? 'w-8 h-8' : 'w-9 h-9'} />
        </div>
      </div>

      {/* Middle Body */}
      <div className="flex-1 space-y-3 min-w-0">
        <p
          className={[
            'text-er-muted leading-relaxed break-words',
            compact ? 'text-xs' : 'text-[13px] sm:text-sm',
          ].join(' ')}
        >
          {description}
        </p>
        {children}
      </div>

      {/* Bottom Colored Accent Bar */}
      <div
        aria-hidden="true"
        className="h-[6px] w-full rounded-full mt-1"
        style={{ background: BAR_VARS[accentBar] }}
      />
    </>
  );

  if (href) {
    return (
      <Link href={href} className={baseClass}>
        {content}
      </Link>
    );
  }

  return <div className={baseClass}>{content}</div>;
}
