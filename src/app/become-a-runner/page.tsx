import Link from 'next/link';
import { ArrowRight, Clock, ShieldCheck, Wallet } from 'lucide-react';
import { ErButton, ErCard, Wordmark } from '@/components/er';
import { ThemeToggle } from '@/components/ThemeToggle';

export default function BecomeARunnerPage() {
  return (
    <div className="min-h-screen bg-er-bg text-er-text flex flex-col">
      {/* Header */}
      <header className="sticky top-0 er-topbar">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-2 sm:gap-4">
          <Link href="/" className="inline-flex items-center shrink-0">
            <Wordmark spaced tone="surface" className="whitespace-nowrap text-lg sm:text-xl" />
          </Link>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <ThemeToggle variant="icon" className="sm:hidden" />
            <ThemeToggle variant="segmented" className="hidden sm:inline-flex" />
            <Link
              href="/login"
              className="hidden sm:inline-flex min-h-[44px] items-center px-3 text-sm font-semibold text-er-text hover:text-er-green-text whitespace-nowrap"
            >
              Sign in
            </Link>
            <Link href="/signup?role=runner" className="shrink-0">
              <ErButton variant="primary" size="sm" className="whitespace-nowrap px-3 sm:px-4">
                Apply to Run
              </ErButton>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-[1000px] mx-auto px-4 sm:px-8 py-12 sm:py-16 space-y-12">
        <div className="text-center space-y-4">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-er-green-text">
            UniUyo Campus Runner Network
          </p>
          <h1 className="text-4xl sm:text-5xl font-bold text-er-text tracking-tight leading-[1.1]">
            Earn 80% on every campus delivery
          </h1>
          <p className="text-base text-er-muted max-w-xl mx-auto leading-relaxed">
            You already walk between faculties, hostels, and cafeterias every day. Turn that movement into instant Naira payouts protected by escrow.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <Link href="/signup?role=runner">
              <ErButton variant="primary" size="lg">
                Start earning now
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </ErButton>
            </Link>
            <Link href="/dashboard/verify">
              <ErButton variant="secondary" size="lg">
                Verify Student ID
              </ErButton>
            </Link>
          </div>
        </div>

        {/* 3 Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <ErCard padding="lg" className="space-y-3 border-t-2 border-t-[var(--accent)]">
            <div className="w-10 h-10 rounded-er-control bg-er-green-soft text-er-green-text flex items-center justify-center">
              <Wallet className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="font-bold text-lg text-er-text">Guaranteed 80% Payout</h2>
            <p className="text-sm text-er-muted leading-relaxed">
              Every delivery fare is held in escrow upfront and released straight to your wallet the moment the requester confirms with their 4-digit PIN.
            </p>
          </ErCard>

          <ErCard padding="lg" className="space-y-3 border-t-2 border-t-[var(--accent)]">
            <div className="w-10 h-10 rounded-er-control bg-er-green-soft text-er-green-text flex items-center justify-center">
              <Clock className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="font-bold text-lg text-er-text">Your Own Schedule</h2>
            <p className="text-sm text-er-muted leading-relaxed">
              Switch On Duty between lectures and Offline while studying. Accept only the campus runs that match your route.
            </p>
          </ErCard>

          <ErCard padding="lg" className="space-y-3 border-t-2 border-t-[var(--accent)]">
            <div className="w-10 h-10 rounded-er-control bg-er-green-soft text-er-green-text flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="font-bold text-lg text-er-text">Verified Student Trust</h2>
            <p className="text-sm text-er-muted leading-relaxed">
              Every Runner verifies their UniUyo Student ID once, and every errand is pre-funded before pickup so you never chase payments.
            </p>
          </ErCard>
        </div>
      </main>
    </div>
  );
}
