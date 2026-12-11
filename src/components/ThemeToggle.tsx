'use client';

import React, { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';

interface ThemeToggleProps {
  variant?: 'icon' | 'segmented' | 'appearance';
  className?: string;
}

export function ThemeToggle({ variant = 'segmented', className = '' }: ThemeToggleProps) {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (variant === 'appearance') {
    const activeChoice = mounted ? theme || 'system' : 'system';
    const options: { value: 'light' | 'dark' | 'system'; label: string }[] = [
      { value: 'light', label: 'Light' },
      { value: 'dark', label: 'Dark' },
      { value: 'system', label: 'System' },
    ];

    return (
      <div
        role="group"
        aria-label="Appearance theme"
        className={`inline-flex flex-wrap items-center rounded-er-control border border-[var(--border)] bg-[var(--surface)] p-1 gap-1 ${className}`}
      >
        {options.map((opt) => {
          const isActive = activeChoice === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={isActive}
              onClick={() => setTheme(opt.value)}
              className={[
                'min-h-[44px] px-4 rounded-er-badge text-sm font-semibold whitespace-nowrap shrink-0 transition-colors',
                'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
                isActive
                  ? 'bg-[var(--accent)] text-[var(--accent-text)]'
                  : 'text-[var(--text)] hover:bg-[var(--surface-hover)]',
              ].join(' ')}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    );
  }

  const isDark = mounted && resolvedTheme === 'dark';

  // Segmented "Day | Night" pill switch matching the upgraded Student Home PDF
  if (variant === 'segmented') {
    return (
      <div
        role="group"
        aria-label="Day or Night mode"
        className={`inline-flex items-center shrink-0 rounded-er-control border border-[var(--border)] bg-[var(--surface)] p-0.5 ${className}`}
      >
        <button
          type="button"
          onClick={() => setTheme('light')}
          aria-pressed={!isDark}
          aria-label="Switch to day mode"
          className={[
            'min-h-[40px] md:min-h-[36px] min-w-[52px] px-3.5 rounded-er-badge text-xs font-semibold whitespace-nowrap shrink-0 transition-colors',
            !isDark
              ? 'bg-[var(--seg-active-bg)] text-[var(--seg-active-text)]'
              : 'text-[var(--text)] hover:bg-[var(--surface-hover)]',
          ].join(' ')}
        >
          Day
        </button>
        <button
          type="button"
          onClick={() => setTheme('dark')}
          aria-pressed={isDark}
          aria-label="Switch to night mode"
          className={[
            'min-h-[40px] md:min-h-[36px] min-w-[56px] px-3.5 rounded-er-badge text-xs font-semibold whitespace-nowrap shrink-0 transition-colors',
            isDark
              ? 'bg-[var(--seg-active-bg)] text-[var(--seg-active-text)]'
              : 'text-[var(--text)] hover:bg-[var(--surface-hover)]',
          ].join(' ')}
        >
          Night
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      aria-label={isDark ? 'Switch to day mode' : 'Switch to night mode'}
      aria-pressed={isDark}
      className={[
        'relative min-w-[44px] min-h-[44px] rounded-er-control border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]',
        'inline-flex items-center justify-center hover:bg-[var(--surface-hover)]',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
        className,
      ].join(' ')}
    >
      <Sun
        aria-hidden="true"
        className={`w-[18px] h-[18px] er-theme-icon ${
          isDark ? 'opacity-0 rotate-90 scale-75' : 'opacity-100 rotate-0 scale-100'
        }`}
      />
      <Moon
        aria-hidden="true"
        className={`w-[18px] h-[18px] absolute er-theme-icon ${
          isDark ? 'opacity-100 rotate-0 scale-100' : 'opacity-0 -rotate-90 scale-75'
        }`}
      />
    </button>
  );
}
