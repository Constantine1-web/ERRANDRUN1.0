import React from 'react';

interface WordmarkProps {
  spaced?: boolean;
  tone?: 'inverse' | 'surface';
  className?: string;
}

export function Wordmark({ spaced = true, tone = 'inverse', className = '' }: WordmarkProps) {
  return (
    <span className={`font-sans font-bold tracking-tight text-xl select-none ${className}`}>
      <span className={tone === 'surface' ? 'text-er-text' : 'text-er-inverse'}>Errand</span>
      {spaced ? ' ' : ''}
      <span className="text-er-green">Run</span>
    </span>
  );
}
