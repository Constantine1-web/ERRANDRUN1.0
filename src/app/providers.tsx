'use client';

import React, { ReactNode, useEffect } from 'react';
import { ThemeProvider } from 'next-themes';
import { Toaster } from 'react-hot-toast';

interface ProvidersProps {
  children: ReactNode;
}

export default function Providers({ children }: ProvidersProps) {
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      document.documentElement.classList.add('theme-ready');
    });
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <ThemeProvider attribute="data-theme" defaultTheme="system" enableSystem={true} storageKey="er-theme">
      {children}
      <Toaster
        position="bottom-center"
        containerStyle={{ zIndex: 60 }}
        toastOptions={{
          style: {
            background: 'var(--surface-raised)',
            color: 'var(--text)',
            border: '1px solid var(--border)',
            boxShadow: 'var(--shadow-modal)',
          },
        }}
      />
    </ThemeProvider>
  );
}
