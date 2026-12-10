'use client';

import React, { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';

interface ThemeToggleProps {
  variant?: 'icon' | 'appearance';
  className?: string;
}

export function ThemeToggle({ variant = 'icon', className = '' }: ThemeToggleProps) {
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
        className={`inline-flex items-center rounded-er-control border border-er-border bg-er-surface p-1 gap-1 ${className}`}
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
                'min-h-[40px] px-4 rounded-er-badge text-sm font-semibold transition-colors',
                'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
                isActive
                  ? 'bg-[var(--accent)] text-[var(--accent-text)]'
                  : 'text-er-text hover:bg-er-surface-hover',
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

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      aria-label={isDark ? 'Switch to day mode' : 'Switch to night mode'}
      aria-pressed={isDark}
      className={[
        'relative min-w-[44px] min-h-[44px] rounded-er-control border border-er-border bg-er-surface text-er-text',
        'inline-flex items-center justify-center hover:bg-er-surface-hover',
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
