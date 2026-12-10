import React from 'react';

export type ErCardVariant = 'default' | 'navy' | 'green';

interface ErCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: ErCardVariant;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const VARIANT_CLASSES: Record<ErCardVariant, string> = {
  default: 'bg-er-surface text-er-text border border-er-border',
  navy: 'bg-er-navy text-er-inverse border border-er-navy-elevated',
  green: 'bg-er-green text-er-navy border border-transparent',
};

const PADDING_CLASSES = {
  none: '',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-7',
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
