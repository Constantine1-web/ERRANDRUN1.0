import React from 'react';

interface ErFormFieldProps {
  id: string;
  label: string;
  labelRight?: React.ReactNode;
  hint?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function ErFormField({
  id,
  label,
  labelRight,
  hint,
  error,
  required,
  children,
  className = '',
}: ErFormFieldProps) {
  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-bold text-er-text">
          {label}
          {required && <span className="sr-only"> (required)</span>}
        </label>
        {labelRight}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-er-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-er-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface ErInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  mono?: boolean;
}

export function ErInput({ hasError, mono, className = '', ...props }: ErInputProps) {
  return (
    <input
      aria-invalid={hasError || undefined}
      className={[
        'w-full min-h-[46px] px-4 rounded-er-control bg-er-surface text-[15px] text-er-text placeholder:text-er-subtle',
        'border transition-colors focus:outline-none',
        hasError
          ? 'border-er-danger focus:border-er-danger'
          : 'border-er-border-input focus:border-er-navy',
        mono ? 'font-mono font-bold' : '',
        'disabled:opacity-60 disabled:cursor-not-allowed',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    />
  );
}

interface ErTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export function ErTextarea({ hasError, className = '', rows = 4, ...props }: ErTextareaProps) {
  return (
    <textarea
      rows={rows}
      aria-invalid={hasError || undefined}
      className={[
        'w-full p-4 rounded-er-control bg-er-surface text-[15px] text-er-text placeholder:text-er-subtle',
        'border transition-colors focus:outline-none resize-y',
        hasError
          ? 'border-er-danger focus:border-er-danger'
          : 'border-er-border-input focus:border-er-navy',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    />
  );
}

interface ErSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export function ErSelect({ hasError, className = '', children, ...props }: ErSelectProps) {
  return (
    <select
      aria-invalid={hasError || undefined}
      className={[
        'w-full min-h-[46px] px-4 rounded-er-control bg-er-surface text-[15px] text-er-text',
        'border transition-colors focus:outline-none',
        hasError
          ? 'border-er-danger focus:border-er-danger'
          : 'border-er-border-input focus:border-er-navy',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {children}
    </select>
  );
}

interface ErFileInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export function ErFileInput({ hasError, className = '', ...props }: ErFileInputProps) {
  return (
    <input
      type="file"
      aria-invalid={hasError || undefined}
      className={[
        'w-full min-h-[46px] px-3 py-2 rounded-er-control bg-er-surface text-sm text-er-text',
        'border transition-colors file:mr-3 file:px-3 file:py-1.5 file:rounded file:border file:border-er-border-input file:bg-er-surface-hover file:text-xs file:font-semibold file:text-er-text hover:file:bg-er-done-bg',
        hasError ? 'border-er-danger' : 'border-er-border-input focus:border-er-navy',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    />
  );
}
