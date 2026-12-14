'use client';

import React from 'react';
import Link from 'next/link';
import { ErListingCard, type CardAccentTone, type MiniDrawingName } from '@/components/er';

const CAMPUS_SERVICES: {
  num: string;
  title: string;
  desc: string;
  category: string;
  drawing: MiniDrawingName;
  accent: CardAccentTone;
}[] = [
  { num: '01', title: 'Cafeteria Pickup', desc: 'Meals and drinks from Main Cafeteria and campus kiosks.', category: 'food_delivery', drawing: 'cafeteria', accent: 'emerald' },
  { num: '02', title: 'Printing & Documents', desc: 'Print handouts, bind projects, and deliver to your hostel or faculty.', category: 'academic', drawing: 'printing', accent: 'navy' },
  { num: '03', title: 'Queue Stand-in', desc: 'Bank, clearance, and registration lines handled by a verified Runner.', category: 'campus_errand', drawing: 'queue', accent: 'amber' },
  { num: '04', title: 'Shopping Assistance', desc: 'Groceries, toiletries, and essentials from campus vendors with escrow budget.', category: 'personal', drawing: 'shopping', accent: 'teal' },
  { num: '05', title: 'Deliveries', desc: 'Point-to-point parcel and gate pickups across UniUyo.', category: 'personal', drawing: 'delivery', accent: 'indigo' },
  { num: '06', title: 'Administrative Errands', desc: 'Faculty office drop-offs, forms, and departmental runs.', category: 'custom', drawing: 'admin', accent: 'coral' },
];

export default function ServicesCatalogPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href="/dashboard/user" className="text-sm text-er-muted hover:text-er-text">
          Back to Home
        </Link>
        <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
          All campus services
        </h1>
        <p className="text-sm text-er-muted">Choose a category to start a new escrow-protected errand.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {CAMPUS_SERVICES.map((svc) => (
          <ErListingCard
            key={svc.num}
            eyebrow={svc.num}
            title={svc.title}
            description={svc.desc}
            drawing={svc.drawing}
            accent={svc.accent}
            href={`/dashboard/errands/new?category=${svc.category}`}
            padding="lg"
            footer={
              <span className="text-sm font-semibold text-er-green-text">
                Start errand →
              </span>
            }
          />
        ))}
      </div>
    </div>
  );
}
