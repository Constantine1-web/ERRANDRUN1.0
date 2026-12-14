import React from 'react';

export type MiniDrawingName =
  | 'cafeteria'
  | 'printing'
  | 'queue'
  | 'shopping'
  | 'delivery'
  | 'admin'
  | 'more'
  | 'wallet'
  | 'runner'
  | 'shield'
  | 'clock'
  | 'errand'
  | 'users';

interface ErMiniDrawingProps {
  name: MiniDrawingName;
  className?: string;
}

/**
 * Minimal monochrome spot drawings matching the restrained editorial style
 * of the card reference grid (uniform 1.65px stroke, zero gradients).
 */
export function ErMiniDrawing({ name, className = 'w-7 h-7' }: ErMiniDrawingProps) {
  const shared = {
    viewBox: '0 0 28 28',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.65,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
    className,
  };

  switch (name) {
    case 'cafeteria':
      return (
        <svg {...shared}>
          <path d="M6 12h12v5.5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5V12Z" />
          <path d="M18 13.5h2a2.5 2.5 0 0 1 0 5h-2" />
          <path d="M4.5 24h15" />
          <path d="M9.5 6.5c0-1.3 1-1.8 1-3" />
          <path d="M13.5 7c0-1.3 1-1.8 1-3" />
        </svg>
      );

    case 'printing':
      return (
        <svg {...shared}>
          <path d="M7 4.5h9l4.5 4.5V23a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 23V6A1.5 1.5 0 0 1 7 4.5Z" />
          <path d="M16 4.5V9h4.5" />
          <path d="M9.5 13.5h8" />
          <path d="M9.5 17h8" />
          <path d="M9.5 20.5h5" />
        </svg>
      );

    case 'queue':
      return (
        <svg {...shared}>
          <rect x="4.5" y="5.5" width="19" height="18" rx="2.5" />
          <path d="M4.5 10.5h19" />
          <path d="M9.5 3.5v4" />
          <path d="M18.5 3.5v4" />
          <path d="M9 15h3.5" />
          <path d="M15.5 15H19" />
          <path d="M9 19h5.5" />
        </svg>
      );

    case 'shopping':
      return (
        <svg {...shared}>
          <path d="M6 10h16l-1.3 12.5a1.5 1.5 0 0 1-1.5 1.3H8.8a1.5 1.5 0 0 1-1.5-1.3L6 10Z" />
          <path d="M10 10V7.8a4 4 0 0 1 8 0V10" />
          <path d="M10.5 14.5h7" />
        </svg>
      );

    case 'delivery':
      return (
        <svg {...shared}>
          <path d="M14 3.5 23 8v12l-9 4.5L5 20V8l9-4.5Z" />
          <path d="M5 8l9 4.5L23 8" />
          <path d="M14 12.5v12" />
          <path d="M9.5 5.8 18.5 10.3" />
        </svg>
      );

    case 'admin':
      return (
        <svg {...shared}>
          <rect x="4" y="8.5" width="20" height="14.5" rx="2" />
          <path d="M10 8.5V6a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 1 18 6v2.5" />
          <path d="M4 14.5h20" />
          <path d="M12.5 14.5h3" />
        </svg>
      );

    case 'more':
      return (
        <svg {...shared}>
          <rect x="4.5" y="4.5" width="8" height="8" rx="1.8" />
          <rect x="15.5" y="4.5" width="8" height="8" rx="1.8" />
          <rect x="4.5" y="15.5" width="8" height="8" rx="1.8" />
          <rect x="15.5" y="15.5" width="8" height="8" rx="1.8" />
        </svg>
      );

    case 'wallet':
      return (
        <svg {...shared}>
          <rect x="3.5" y="6.5" width="21" height="15.5" rx="2.5" />
          <path d="M3.5 11.5h21" />
          <rect x="16.5" y="14.5" width="8" height="4.5" rx="1" />
          <circle cx="19" cy="16.75" r="0.6" fill="currentColor" stroke="none" />
        </svg>
      );

    case 'runner':
      return (
        <svg {...shared}>
          <path d="M5 21.5h18" />
          <path d="M7.5 19v-4.5" />
          <path d="M12.5 19v-7.5" />
          <path d="M17.5 19V9.5" />
          <path d="M6.5 12.5 12.5 8l3.5 2 5-5" />
          <path d="M17.5 5H21v3.5" />
        </svg>
      );

    case 'shield':
      return (
        <svg {...shared}>
          <path d="M14 3.5 22 6.8v6.2c0 5.1-3.3 9.2-8 11-4.7-1.8-8-5.9-8-11V6.8L14 3.5Z" />
          <path d="m10.2 14 2.6 2.6 5.2-5.4" />
        </svg>
      );

    case 'clock':
      return (
        <svg {...shared}>
          <circle cx="14" cy="14" r="9.5" />
          <path d="M14 8.5V14l3.5 2.5" />
        </svg>
      );

    case 'users':
      return (
        <svg {...shared}>
          <circle cx="14" cy="14" r="9.5" />
          <circle cx="14" cy="11.2" r="2.8" />
          <path d="M8.8 20.5a5.5 5.5 0 0 1 10.4 0" />
        </svg>
      );

    case 'errand':
    default:
      return (
        <svg {...shared}>
          <circle cx="14" cy="14" r="9.5" />
          <ellipse cx="14" cy="14" rx="4.2" ry="9.5" />
          <path d="M4.8 14h18.4" />
        </svg>
      );
  }
}
