import React from 'react';
import Link from 'next/link';
import { ErMiniDrawing, type MiniDrawingName } from './ErMiniDrawing';

export type CardAccentTone = 'emerald' | 'navy' | 'amber' | 'teal' | 'indigo' | 'coral' | 'danger' | 'neutral';

const ACCENT_VAR: Record<CardAccentTone, string> = {
  emerald: 'var(--bar-emerald)',
  navy: 'var(--bar-navy)',
  amber: 'var(--bar-amber)',
  teal: 'var(--bar-teal)',
  indigo: 'var(--bar-indigo)',
  coral: 'var(--bar-coral)',
  danger: 'var(--danger)',
  neutral: 'var(--border-strong)',
};

export interface ErListingCardProps {
  eyebrow?: string;
  title: string;
  description?: string;
  drawing: MiniDrawingName;
  accent?: CardAccentTone;
  href?: string;
  onClick?: () => void;
  padding?: 'sm' | 'md' | 'lg';
  footer?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

const PAD_CLASS = {
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-5 sm:p-6',
};

/**
 * Clean editorial card listing following the user's reference layout:
 * top label/title + minimal monochrome drawing on the right, concise body copy,
 * optional metadata/action footer, and a subtle horizontal color bar at the bottom.
 */
export function ErListingCard({
  eyebrow,
  title,
  description,
  drawing,
  accent = 'emerald',
  href,
  onClick,
  padding = 'md',
  footer,
  children,
  className = '',
}: ErListingCardProps) {
  const isInteractive = Boolean(href || onClick);

  const inner = (
    <div
      className={[
        'h-full rounded-er-card bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]',
        'shadow-[var(--shadow-card)] flex flex-col justify-between gap-3.5 transition-colors',
        isInteractive ? 'hover:border-[var(--border-strong)] er-tile-lift' : '',
        PAD_CLASS[padding],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="space-y-3 min-w-0">
        {/* Top Row: Eyebrow / Title left + tiny monochrome drawing right */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            {eyebrow && (
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)] truncate">
                {eyebrow}
              </p>
            )}
            <h3 className="text-[15px] sm:text-base font-bold text-[var(--text)] leading-snug break-words">
              {title}
            </h3>
          </div>
          <ErMiniDrawing
            name={drawing}
            className="w-7 h-7 sm:w-8 sm:h-8 text-[var(--text-muted)] shrink-0 mt-0.5"
          />
        </div>

        {description && (
          <p className="text-xs sm:text-[13.5px] text-[var(--text-muted)] leading-relaxed break-words">
            {description}
          </p>
        )}

        {children}
      </div>

      <div className="space-y-3 pt-1">
        {footer && <div className="flex flex-wrap items-center justify-between gap-2">{footer}</div>}
        <span
          aria-hidden="true"
          className="block h-1.5 w-full rounded-full"
          style={{ backgroundColor: ACCENT_VAR[accent] }}
        />
      </div>
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="block h-full rounded-er-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
      >
        {inner}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="block w-full h-full text-left rounded-er-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
      >
        {inner}
      </button>
    );
  }

  return inner;
}
