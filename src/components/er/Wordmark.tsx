import React from 'react';

interface WordmarkProps {
  spaced?: boolean;
  tone?: 'inverse' | 'surface' | 'auto';
  className?: string;
}

export function Wordmark({ spaced = true, tone = 'auto', className = '' }: WordmarkProps) {
  const leadClass =
    tone === 'inverse'
      ? 'text-er-inverse'
      : tone === 'surface'
      ? 'text-er-text'
      : 'text-[var(--sidebar-text-strong)]';

  const accentClass = tone === 'inverse' ? 'text-er-green' : 'text-[var(--link)]';

  return (
    <span className={`font-sans font-bold tracking-tight text-xl select-none ${className}`}>
      <span className={leadClass}>Errand</span>
      {spaced ? ' ' : ''}
      <span className={accentClass}>Run</span>
    </span>
  );
}
