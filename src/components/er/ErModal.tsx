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
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 flex items-center justify-center p-4"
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
        className={`w-full ${maxWidthClass} rounded-er-card bg-[var(--surface-raised)] border border-[var(--border)] p-6 space-y-5`}
        style={{ boxShadow: 'var(--shadow-modal)' }}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 id="er-modal-title" className="text-[22px] font-bold text-er-text leading-tight">
              {title}
            </h2>
            {subtitle && <p className="text-sm text-er-muted">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-2 text-sm font-medium text-er-muted hover:text-er-text transition-colors rounded-er-badge"
          >
            Close
          </button>
        </div>
        <div>{children}</div>
      </div>
    </div>
  );
}
