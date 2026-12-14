import React from 'react';

export type ErIllustrationName =
  | 'cafeteria'
  | 'printing'
  | 'queue'
  | 'shopping'
  | 'delivery'
  | 'admin'
  | 'more'
  | 'post'
  | 'runner'
  | 'track';

export type ErAccentBarTone =
  | 'cafeteria'
  | 'printing'
  | 'queue'
  | 'shopping'
  | 'delivery'
  | 'admin'
  | 'more'
  | 'completed'
  | 'cancelled';

export function mapCategoryToIllustration(category?: string | null, title?: string | null): ErIllustrationName {
  const lowerTitle = (title || '').toLowerCase();
  if (lowerTitle.includes('print') || lowerTitle.includes('document') || lowerTitle.includes('handout')) {
    return 'printing';
  }
  if (lowerTitle.includes('queue') || lowerTitle.includes('line') || lowerTitle.includes('bank')) {
    return 'queue';
  }
  if (lowerTitle.includes('shop') || lowerTitle.includes('grocery') || lowerTitle.includes('buy')) {
    return 'shopping';
  }
  if (lowerTitle.includes('food') || lowerTitle.includes('cafeteria') || lowerTitle.includes('rice') || lowerTitle.includes('meal')) {
    return 'cafeteria';
  }
  if (lowerTitle.includes('admin') || lowerTitle.includes('office') || lowerTitle.includes('faculty') || lowerTitle.includes('form')) {
    return 'admin';
  }

  switch (category) {
    case 'food_delivery':
      return 'cafeteria';
    case 'academic':
      return 'printing';
    case 'campus_errand':
      return 'queue';
    case 'personal':
      return 'delivery';
    case 'custom':
      return 'admin';
    default:
      return 'delivery';
  }
}

export function mapCategoryToAccentBar(
  category?: string | null,
  title?: string | null,
  status?: string | null
): ErAccentBarTone {
  if (status === 'completed') return 'completed';
  if (status === 'cancelled' || status === 'disputed') return 'cancelled';

  const illustration = mapCategoryToIllustration(category, title);
  switch (illustration) {
    case 'cafeteria':
      return 'cafeteria';
    case 'printing':
      return 'printing';
    case 'queue':
      return 'queue';
    case 'shopping':
      return 'shopping';
    case 'admin':
      return 'admin';
    case 'more':
      return 'more';
    default:
      return 'delivery';
  }
}

interface ErCardIllustrationProps {
  name: ErIllustrationName;
  className?: string;
}

/**
 * Tiny monochrome editorial line-art drawings depicting each ErrandRun card topic.
 */
export function ErCardIllustration({ name, className = 'w-9 h-9' }: ErCardIllustrationProps) {
  const common = {
    viewBox: '0 0 40 40',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true,
  };

  switch (name) {
    case 'cafeteria':
      return (
        <svg {...common}>
          {/* Steaming cup & saucer */}
          <path d="M10 18h16v7a8 8 0 0 1-16 0v-7Z" />
          <path d="M26 20h3a3 3 0 0 1 0 6h-3" />
          <path d="M8 33h20" />
          <path d="M14 13c0-2 1.8-2 1.8-4" />
          <path d="M19 13c0-2 1.8-2 1.8-4" />
          <path d="M23.5 13c0-1.6 1.4-1.6 1.4-3.2" />
        </svg>
      );

    case 'printing':
      return (
        <svg {...common}>
          {/* Printer with document sheet */}
          <path d="M13 14V8h14v6" />
          <rect x="7" y="14" width="26" height="12" rx="2.5" />
          <path d="M13 22h14v10H13V22Z" fill="var(--surface)" />
          <path d="M16 25.5h8" />
          <path d="M16 28.5h5" />
          <circle cx="28.5" cy="18" r="1" fill="currentColor" stroke="none" />
        </svg>
      );

    case 'queue':
      return (
        <svg {...common}>
          {/* Clock & waiting queue indicator */}
          <circle cx="20" cy="20" r="12" />
          <path d="M20 13v7l4.5 3" />
          <path d="M16 5.5h8" />
          <path d="M20 5.5V8" />
        </svg>
      );

    case 'shopping':
      return (
        <svg {...common}>
          {/* Campus shopping bag */}
          <path d="M10 15h20l-1.8 17H11.8L10 15Z" />
          <path d="M15 15v-2.5a5 5 0 0 1 10 0V15" />
          <path d="M16 21h8" />
          <path d="M18 25h4" />
        </svg>
      );

    case 'delivery':
      return (
        <svg {...common}>
          {/* Parcel box with quick delivery motion lines */}
          <path d="M13 14l9-5 9 5v12l-9 5-9-5V14Z" />
          <path d="M13 14l9 5 9-5" />
          <path d="M22 19v12" />
          <path d="M6 17h4" />
          <path d="M5 22h5" />
          <path d="M7 27h3" />
        </svg>
      );

    case 'admin':
      return (
        <svg {...common}>
          {/* Briefcase / departmental documents */}
          <rect x="7" y="13" width="26" height="18" rx="2.5" />
          <path d="M15 13v-2.5A2.5 2.5 0 0 1 17.5 8h5A2.5 2.5 0 0 1 25 10.5V13" />
          <path d="M7 20h26" />
          <path d="M18 20v3h4v-3" />
        </svg>
      );

    case 'more':
      return (
        <svg {...common}>
          {/* Campus globe / network */}
          <circle cx="20" cy="20" r="12" />
          <ellipse cx="20" cy="20" rx="5.5" ry="12" />
          <path d="M8.5 16h23" />
          <path d="M8.5 24h23" />
        </svg>
      );

    case 'post':
      return (
        <svg {...common}>
          {/* Errand request note & pen */}
          <rect x="8" y="8" width="18" height="24" rx="2.5" />
          <path d="M12.5 14h9" />
          <path d="M12.5 19h9" />
          <path d="M12.5 24h5.5" />
          <path d="M25 27l6.5-6.5a1.8 1.8 0 0 1 2.5 2.5L27.5 29.5 24 30.5l1-3.5Z" fill="var(--surface)" />
        </svg>
      );

    case 'runner':
      return (
        <svg {...common}>
          {/* Verified student runner badge */}
          <circle cx="20" cy="20" r="12" />
          <circle cx="20" cy="16" r="4" />
          <path d="M12.5 28.5a8.5 8.5 0 0 1 15 0" />
        </svg>
      );

    case 'track':
      return (
        <svg {...common}>
          {/* Live shield & PIN confirmation check */}
          <path d="M20 7l11 4v8.5c0 6.5-4.6 11.4-11 13.5-6.4-2.1-11-7-11-13.5V11l11-4Z" />
          <path d="M15.5 20.5l3.2 3.2 6.3-6.7" />
        </svg>
      );
  }
}
