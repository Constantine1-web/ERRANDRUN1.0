'use client';

import React, { useEffect } from 'react';

interface ErModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function ErModal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidthClass = 'max-w-[460px]',
}: ErModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 flex items-center justify-center p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
      style={{ backgroundColor: 'var(--backdrop)', zIndex: 'var(--z-modal)' }}
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="er-modal-title"
        className={`w-full ${maxWidthClass} max-h-[calc(100dvh-2rem)] flex flex-col rounded-er-card bg-[var(--surface-raised)] border border-[var(--border)]`}
        style={{ boxShadow: 'var(--shadow-modal)' }}
      >
        <div className="flex items-start justify-between gap-3 p-5 sm:p-6 pb-3 sm:pb-4 shrink-0">
          <div className="space-y-1 min-w-0">
            <h2 id="er-modal-title" className="text-xl sm:text-[22px] font-bold text-er-text leading-tight break-words">
              {title}
            </h2>
            {subtitle && <p className="text-sm text-er-muted break-words">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-h-[44px] min-w-[44px] px-2.5 shrink-0 inline-flex items-center justify-center text-sm font-medium text-er-muted hover:text-er-text hover:bg-er-surface-hover transition-colors rounded-er-badge"
          >
            Close
          </button>
        </div>
        <div className="overflow-y-auto px-5 sm:px-6 pb-5 sm:pb-6 pt-1">
          {children}
        </div>
      </div>
    </div>
  );
}
