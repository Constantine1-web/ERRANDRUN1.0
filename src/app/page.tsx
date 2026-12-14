'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ErButton,
  ErCard,
  ErListingCard,
  Wordmark,
  type ErAccentBarTone,
  type ErIllustrationName,
} from '@/components/er';
import { ThemeToggle } from '@/components/ThemeToggle';

const SERVICES: {
  num: string;
  title: string;
  desc: string;
  href: string;
  illustration: ErIllustrationName;
  accentBar: ErAccentBarTone;
}[] = [
  { num: '01', title: 'Cafeteria Pickup', desc: 'Hot meals and drinks delivered straight from campus cafeterias.', href: '/signup?role=user', illustration: 'cafeteria', accentBar: 'cafeteria' },
  { num: '02', title: 'Printing & Documents', desc: 'Print handouts, bind projects, and deliver to your hostel or faculty.', href: '/signup?role=user', illustration: 'printing', accentBar: 'printing' },
  { num: '03', title: 'Queue Stand-in', desc: 'Bank, clearance, and registration lines handled by a verified Runner.', href: '/signup?role=user', illustration: 'queue', accentBar: 'queue' },
  { num: '04', title: 'Shopping Assistance', desc: 'Groceries and essentials from campus vendors with escrow protection.', href: '/signup?role=user', illustration: 'shopping', accentBar: 'shopping' },
  { num: '05', title: 'Deliveries', desc: 'Fast point-to-point parcel and gate pickups across UniUyo.', href: '/signup?role=user', illustration: 'delivery', accentBar: 'delivery' },
  { num: '06', title: 'Administrative Errands', desc: 'Faculty office drop-offs, forms, and departmental runs.', href: '/signup?role=user', illustration: 'admin', accentBar: 'admin' },
];

export default function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-er-bg text-er-text flex flex-col">
      {/* Navy Top Header + Hero */}
      <div className="bg-er-navy text-er-inverse">
        <header className="max-w-[1160px] mx-auto px-4 sm:px-8 h-20 flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center shrink-0">
            <Wordmark spaced={false} className="whitespace-nowrap" />
          </Link>

          <nav aria-label="Landing navigation" className="hidden md:flex items-center gap-8 text-sm font-medium text-er-navy-muted">
            <a href="#how-it-works" className="hover:text-er-inverse transition-colors">
              How it Works
            </a>
            <a href="#services" className="hover:text-er-inverse transition-colors">
              Services
            </a>
            <Link href="/become-a-runner" className="hover:text-er-inverse transition-colors">
              For Runners
            </Link>
          </nav>

          <div className="hidden md:flex items-center gap-4">
            <ThemeToggle variant="icon" />
            <Link href="/login" className="text-sm font-semibold text-er-inverse hover:text-er-green transition-colors">
              Sign in
            </Link>
            <Link
              href="/signup"
              className="min-h-[42px] px-5 rounded-er-control bg-er-green text-er-navy font-semibold text-sm inline-flex items-center hover:bg-er-green-hover transition-colors"
            >
              Get started
            </Link>
          </div>

          <div className="md:hidden flex items-center gap-2 shrink-0">
            <ThemeToggle variant="icon" />
            <button
              type="button"
              aria-label="Toggle menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="min-h-[44px] px-4 rounded-er-control border border-er-navy-elevated text-sm font-semibold text-er-inverse whitespace-nowrap shrink-0"
            >
              {mobileMenuOpen ? 'Close' : 'Menu'}
            </button>
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-er-navy-elevated px-5 py-4 space-y-3">
            <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm text-er-navy-muted">
              How it Works
            </a>
            <a href="#services" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm text-er-navy-muted">
              Services
            </a>
            <Link href="/login" className="block py-2 text-sm font-semibold text-er-inverse">
              Sign in
            </Link>
            <Link
              href="/signup"
              className="min-h-[44px] w-full rounded-er-control bg-er-green text-er-navy font-semibold text-sm inline-flex items-center justify-center"
            >
              Get started
            </Link>
          </div>
        )}

        {/* Hero Section */}
        <section className="max-w-[1160px] mx-auto px-5 sm:px-8 pt-10 pb-16 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight leading-[1.06]">
              <span className="block text-er-inverse">Your campus.</span>
              <span className="block text-er-inverse">Your errands.</span>
              <span className="block text-er-green">Already handled.</span>
            </h1>

            <p className="text-[16px] text-er-navy-muted max-w-md leading-relaxed">
              From cafeteria pickups to faculty deliveries, get a verified student Runner to handle the run.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/signup?role=user"
                className="min-h-[46px] px-6 rounded-er-control bg-er-green text-er-navy font-semibold text-[15px] inline-flex items-center hover:bg-er-green-hover transition-colors"
              >
                Request an Errand
              </Link>
              <Link
                href="/signup?role=runner"
                className="min-h-[46px] px-6 rounded-er-control border border-er-navy-subtle text-er-inverse font-semibold text-[15px] inline-flex items-center hover:bg-er-navy-elevated transition-colors"
              >
                Earn as a Runner
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-er-card bg-er-navy-card border border-er-navy-elevated p-5 sm:p-6 min-h-[290px] flex flex-col justify-between">
              <p className="text-xs text-er-navy-muted text-right">
                UniUyo Main Campus · Verified Student Network
              </p>

              <ErCard padding="md" className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[15px] font-bold text-er-text">Cafeteria pickup</p>
                    <p className="text-xs text-er-muted mt-0.5">Cafeteria to Hostel</p>
                  </div>
                  <span className="font-mono font-bold text-base text-er-text">₦800</span>
                </div>

                {/* OPay-style rolling line & ticking stage stepper */}
                <div className="pt-3 border-t border-er-divider space-y-2.5" aria-label="Errand progress: Matching, In progress, Delivered">
                  <div className="flex items-center px-1">
                    {/* Node 1: Matching */}
                    <span
                      aria-hidden="true"
                      className="er-opay-node-1 w-6 h-6 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] inline-flex items-center justify-center shrink-0"
                    >
                      <svg viewBox="0 0 16 16" fill="none" className="w-3.5 h-3.5 text-[var(--accent-text)]">
                        <path
                          d="M3.5 8.5L6.5 11.5L12.5 4.5"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="er-opay-check-1"
                        />
                      </svg>
                    </span>

                    {/* Connector 1 */}
                    <span
                      aria-hidden="true"
                      className="relative flex-1 h-[3px] mx-1.5 rounded-full bg-[var(--border)] overflow-hidden"
                    >
                      <span className="er-opay-line-1 absolute inset-0 rounded-full" />
                    </span>

                    {/* Node 2: In progress */}
                    <span
                      aria-hidden="true"
                      className="er-opay-node-2 w-6 h-6 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] inline-flex items-center justify-center shrink-0"
                    >
                      <svg viewBox="0 0 16 16" fill="none" className="w-3.5 h-3.5 text-[var(--accent-text)]">
                        <path
                          d="M3.5 8.5L6.5 11.5L12.5 4.5"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="er-opay-check-2"
                        />
                      </svg>
                    </span>

                    {/* Connector 2 */}
                    <span
                      aria-hidden="true"
                      className="relative flex-1 h-[3px] mx-1.5 rounded-full bg-[var(--border)] overflow-hidden"
                    >
                      <span className="er-opay-line-2 absolute inset-0 rounded-full" />
                    </span>

                    {/* Node 3: Delivered */}
                    <span
                      aria-hidden="true"
                      className="er-opay-node-3 w-6 h-6 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] inline-flex items-center justify-center shrink-0"
                    >
                      <svg viewBox="0 0 16 16" fill="none" className="w-3.5 h-3.5 text-[var(--accent-text)]">
                        <path
                          d="M3.5 8.5L6.5 11.5L12.5 4.5"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="er-opay-check-3"
                        />
                      </svg>
                    </span>
                  </div>

                  <div className="grid grid-cols-3 text-[11px] sm:text-xs font-semibold">
                    <span className="er-opay-label-1 text-left text-er-muted whitespace-nowrap">
                      Matching
                    </span>
                    <span className="er-opay-label-2 text-center text-er-muted whitespace-nowrap">
                      In progress
                    </span>
                    <span className="er-opay-label-3 text-right text-er-muted whitespace-nowrap">
                      Delivered
                    </span>
                  </div>
                </div>
              </ErCard>
            </div>
          </div>
        </section>
      </div>

      {/* Our Services */}
      <section id="services" className="max-w-[1160px] mx-auto w-full px-5 sm:px-8 py-14 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-2xl sm:text-3xl font-bold text-er-text">Our services</h2>
            <p className="text-sm text-er-muted">Everything you need, all in one place.</p>
          </div>
          <Link href="/signup" className="text-sm font-semibold text-er-green-text underline">
            View all services
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {SERVICES.map((svc) => (
            <ErListingCard
              key={svc.num}
              eyebrow={svc.num}
              title={svc.title}
              description={svc.desc}
              illustration={svc.illustration}
              accentBar={svc.accentBar}
              href={svc.href}
            />
          ))}
        </div>
      </section>

      {/* How It Works + Peer Trust Card */}
      <section id="how-it-works" className="max-w-[1160px] mx-auto w-full px-5 sm:px-8 pb-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          <h2 className="text-2xl sm:text-3xl font-bold text-er-text">How it works</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {(
              [
                { n: 'Step 01', t: 'Post your errand', d: 'Say what you need and where it goes.', illustration: 'post', accentBar: 'cafeteria' },
                { n: 'Step 02', t: 'Get a Runner', d: 'A verified student accepts it.', illustration: 'runner', accentBar: 'delivery' },
                { n: 'Step 03', t: 'Track and confirm', d: 'Follow it live, then share your PIN on arrival.', illustration: 'track', accentBar: 'queue' },
              ] as const
            ).map((item) => (
              <ErListingCard
                key={item.n}
                eyebrow={item.n}
                title={item.t}
                description={item.d}
                illustration={item.illustration}
                accentBar={item.accentBar}
                compact
              />
            ))}
          </div>
        </div>

        <ErCard variant="navy" padding="lg" className="lg:col-span-5 space-y-4">
          <h2 className="text-2xl font-bold text-er-inverse leading-snug">
            Built for students.
            <br />
            Run by peers.
          </h2>
          <p className="text-sm text-er-navy-muted leading-relaxed">
            Every Runner is a verified student. Payments stay in escrow until you confirm delivery.
          </p>
          <div className="pt-1">
            <Link href="/signup">
              <ErButton variant="primary">Join ErrandRun</ErButton>
            </Link>
          </div>
        </ErCard>
      </section>

      {/* Bottom Trust Bar */}
      <footer className="max-w-[1160px] mx-auto w-full px-5 sm:px-8 pb-12 mt-auto">
        <div className="rounded-er-card bg-er-navy text-er-inverse px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-medium">
          <span>• Verified student Runners</span>
          <span>• Escrow-protected payments</span>
          <span>• Fast, reliable service</span>
        </div>
      </footer>
    </div>
  );
}
