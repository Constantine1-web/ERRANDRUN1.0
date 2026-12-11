import React from 'react';
import Link from 'next/link';
import { Wordmark } from './Wordmark';
import { ThemeToggle } from '@/components/ThemeToggle';

interface ErAuthSplitProps {
  headlineTop: string;
  headlineAccent: string;
  description: string;
  footerCaption?: string;
  children: React.ReactNode;
}

export function ErAuthSplit({
  headlineTop,
  headlineAccent,
  description,
  footerCaption = 'UniUyo campus logistics',
  children,
}: ErAuthSplitProps) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-er-bg">
      {/* Left Navy Brand Panel */}
      <aside className="bg-[var(--sidebar-bg)] text-er-inverse border-b lg:border-b-0 lg:border-r border-[var(--border-sidebar)] p-8 sm:p-12 lg:p-14 flex flex-col justify-between gap-10">
        <Link href="/" className="inline-flex items-center w-fit">
          <Wordmark spaced={false} />
        </Link>

        <div className="max-w-md space-y-4 py-4">
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.08] whitespace-pre-line">
            <span className="text-er-inverse block">{headlineTop}</span>
            <span className="text-er-green block">{headlineAccent}</span>
          </h1>
          <p className="text-[15px] text-er-navy-muted leading-relaxed">{description}</p>
        </div>

        <p className="text-sm text-er-navy-subtle">{footerCaption}</p>
      </aside>

      {/* Right Form Panel */}
      <main className="relative flex items-center justify-center px-6 pb-8 pt-20 sm:p-12 bg-er-bg">
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
          <ThemeToggle variant="segmented" />
        </div>
        <div className="w-full max-w-[440px]">{children}</div>
      </main>
    </div>
  );
}
