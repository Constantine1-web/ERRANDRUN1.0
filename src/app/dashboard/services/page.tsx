'use client';

import React from 'react';
import Link from 'next/link';
import { ErCard } from '@/components/er';

const CAMPUS_SERVICES = [
  { num: '01', title: 'Cafeteria Pickup', desc: 'Meals and drinks from Main Cafeteria and campus kiosks.', category: 'food_delivery' },
  { num: '02', title: 'Printing & Documents', desc: 'Print handouts, bind projects, and deliver to your hostel or faculty.', category: 'academic' },
  { num: '03', title: 'Queue Stand-in', desc: 'Bank, clearance, and registration lines handled by a verified Runner.', category: 'campus_errand' },
  { num: '04', title: 'Shopping Assistance', desc: 'Groceries, toiletries, and essentials from campus vendors with escrow budget.', category: 'personal' },
  { num: '05', title: 'Deliveries', desc: 'Point-to-point parcel and gate pickups across UniUyo.', category: 'personal' },
  { num: '06', title: 'Administrative Errands', desc: 'Faculty office drop-offs, forms, and departmental runs.', category: 'custom' },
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
          <Link key={svc.num} href={`/dashboard/errands/new?category=${svc.category}`} className="block">
            <ErCard padding="lg" className="h-full space-y-2 hover:border-er-navy transition-colors">
              <span className="font-mono text-xs text-er-muted">{svc.num}</span>
              <h2 className="text-lg font-bold text-er-text">{svc.title}</h2>
              <p className="text-sm text-er-muted leading-relaxed">{svc.desc}</p>
              <span className="inline-block pt-2 text-sm font-semibold text-er-green-text">
                Start errand →
              </span>
            </ErCard>
          </Link>
        ))}
      </div>
    </div>
  );
}
