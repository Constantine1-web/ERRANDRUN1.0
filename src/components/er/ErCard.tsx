import React from 'react';

export type ErCardVariant = 'default' | 'navy' | 'green';

interface ErCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: ErCardVariant;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const VARIANT_CLASSES: Record<ErCardVariant, string> = {
  default: 'bg-er-surface text-er-text border border-er-border shadow-[var(--shadow-card)]',
  navy: 'bg-[var(--featured-bg)] text-[var(--featured-text)] border border-[var(--featured-border)] shadow-[var(--shadow-card)]',
  green: 'bg-er-green text-[var(--accent-text)] border border-transparent shadow-[var(--shadow-card)]',
};

const PADDING_CLASSES = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-5 sm:p-6',
};

export function ErCard({
  variant = 'default',
  padding = 'md',
  className = '',
  children,
  ...props
}: ErCardProps) {
  return (
    <div
      className={`rounded-er-card ${VARIANT_CLASSES[variant]} ${PADDING_CLASSES[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
