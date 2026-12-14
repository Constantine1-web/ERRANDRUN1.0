'use client';

import React from 'react';
import { Check, Loader2 } from 'lucide-react';

export type ErButtonVariant =
  | 'primary'
  | 'dark'
  | 'secondary'
  | 'warning'
  | 'danger'
  | 'danger-outline'
  | 'ghost'
  | 'toggle';

export type ErButtonSize = 'sm' | 'md' | 'lg';

export interface ErButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ErButtonVariant;
  size?: ErButtonSize;
  active?: boolean;
  isLoading?: boolean;
  loadingLabel?: string;
  isSuccess?: boolean;
  pulseOnce?: boolean;
  fullWidth?: boolean;
}

const SIZE_CLASSES: Record<ErButtonSize, string> = {
  sm: 'min-h-[44px] sm:min-h-[40px] px-4 text-sm',
  md: 'min-h-[44px] px-5 text-[15px]',
  lg: 'min-h-[48px] px-6 text-[15px]',
};

function getVariantClasses(variant: ErButtonVariant, active?: boolean): string {
  switch (variant) {
    case 'primary':
      return 'bg-er-green text-er-navy hover:bg-er-green-hover border border-transparent';
    case 'dark':
      return 'bg-[#0C1A2B] text-white hover:bg-[#14263C] border border-[var(--border-strong)]';
    case 'secondary':
      return 'bg-er-surface text-er-text border border-er-border-input hover:bg-er-surface-hover';
    case 'warning':
      return 'bg-er-surface text-er-warn-text border border-er-warn-border hover:bg-er-surface-hover';
    case 'danger':
      return 'bg-er-danger text-er-inverse hover:bg-er-danger-hover border border-transparent';
    case 'danger-outline':
      return 'bg-er-surface text-er-danger-text border border-er-danger-text hover:bg-er-danger-soft';
    case 'ghost':
      return 'bg-transparent text-er-muted hover:text-er-text hover:bg-er-done-bg border border-transparent';
    case 'toggle':
      return active
        ? 'bg-er-green text-er-navy border border-transparent min-w-[68px]'
        : 'bg-er-surface text-er-text border border-er-border-input hover:bg-er-surface-hover min-w-[68px]';
  }
}

function getMotionClasses(variant: ErButtonVariant, pulseOnce?: boolean): string {
  const base =
    variant === 'primary' || variant === 'dark'
      ? 'er-btn-primary'
      : variant === 'danger' || variant === 'danger-outline'
      ? 'er-btn-danger'
      : variant === 'toggle'
      ? 'er-btn-toggle'
      : 'er-btn-secondary';
  return pulseOnce ? `${base} er-btn-pulse-once` : base;
}

export function ErButton({
  variant = 'primary',
  size = 'md',
  active = false,
  isLoading = false,
  loadingLabel,
  isSuccess = false,
  pulseOnce = false,
  fullWidth = false,
  className = '',
  disabled,
  children,
  type = 'button',
  ...props
}: ErButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={[
        'inline-flex items-center justify-center gap-2 rounded-er-control font-semibold',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
        'disabled:bg-[var(--neutral-bg)] disabled:text-[var(--neutral-text)] disabled:border-[var(--border)] disabled:shadow-none disabled:cursor-not-allowed',
        SIZE_CLASSES[size],
        getVariantClasses(variant, active),
        getMotionClasses(variant, pulseOnce),
        fullWidth ? 'w-full' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {isLoading && <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />}
      {!isLoading && isSuccess && <Check className="w-4 h-4 shrink-0 er-check-morph" aria-hidden="true" />}
      {isLoading && loadingLabel ? loadingLabel : children}
    </button>
  );
}
