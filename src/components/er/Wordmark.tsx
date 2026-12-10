import React from 'react';

interface WordmarkProps {
  spaced?: boolean;
  className?: string;
}

export function Wordmark({ spaced = true, className = '' }: WordmarkProps) {
  return (
    <span className={`font-sans font-bold tracking-tight text-xl select-none ${className}`}>
      <span className="text-er-inverse">Errand</span>
      {spaced ? ' ' : ''}
      <span className="text-er-green">Run</span>
    </span>
  );
}
