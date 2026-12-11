'use client';

import React from 'react';

export interface FilterTabOption<T extends string = string> {
  value: T;
  label: string;
}

interface ErFilterTabsProps<T extends string = string> {
  options: FilterTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}

export function ErFilterTabs<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel = 'Filter options',
  className = '',
}: ErFilterTabsProps<T>) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={`flex flex-wrap items-center gap-2 ${className}`}>
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(opt.value)}
            className={[
              'min-h-[44px] px-4 rounded-er-control text-sm font-semibold whitespace-nowrap shrink-0 transition-colors',
              'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
              isActive
                ? 'bg-[var(--seg-active-bg)] text-[var(--seg-active-text)] border border-[var(--seg-active-bg)] shadow-[var(--shadow-card)]'
                : 'bg-er-surface text-er-text border border-er-border hover:bg-er-surface-hover',
            ].join(' ')}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
