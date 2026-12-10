import React from 'react';

interface ErBannerProps {
  variant?: 'info' | 'highlight' | 'danger';
  children: React.ReactNode;
  className?: string;
}

const BANNER_CLASSES = {
  info: 'bg-er-green-soft text-er-green-banner',
  highlight: 'bg-er-gold-soft text-er-gold-text',
  danger: 'bg-er-danger-soft text-er-danger-text',
};

export function ErBanner({ variant = 'info', children, className = '' }: ErBannerProps) {
  return (
    <div
      role="status"
      className={`rounded-er-control px-4 py-3 text-[13.5px] font-medium leading-snug ${BANNER_CLASSES[variant]} ${className}`}
    >
      {children}
    </div>
  );
}
