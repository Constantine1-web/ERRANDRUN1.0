import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ErButton, ErListingCard, Wordmark, type CardAccentTone, type MiniDrawingName } from '@/components/er';
import { ThemeToggle } from '@/components/ThemeToggle';

export default function RequestErrandPage() {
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
            <Link href="/signup?role=user" className="shrink-0">
              <ErButton variant="primary" size="sm" className="whitespace-nowrap px-3 sm:px-4">
                Get Started
              </ErButton>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-[1000px] mx-auto px-4 sm:px-8 py-12 sm:py-16 space-y-10">
        <div className="text-center space-y-4">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-er-green-text">
            UniUyo Campus Task Delegation
          </p>
          <h1 className="text-3xl sm:text-5xl font-bold text-er-text tracking-tight leading-[1.1]">
            Stop standing in lines. Delegate today.
          </h1>
          <p className="text-sm sm:text-base text-er-muted max-w-xl mx-auto leading-relaxed">
            From cafeteria food to faculty photocopies, verified student Runners are already moving in your direction. Post an errand with escrow protection and confirm delivery with your 4-digit PIN.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <Link href="/signup?role=user">
              <ErButton variant="primary" size="lg">
                Post your first errand
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </ErButton>
            </Link>
          </div>
        </div>

        {/* Categories */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            {
              eyebrow: '01 · FOOD',
              drawing: 'cafeteria' as MiniDrawingName,
              accent: 'emerald' as CardAccentTone,
              title: 'Cafeteria & Hot Meals',
              desc: 'Skip peak lunch queues. Your Runner picks up your meal and delivers straight to your hostel or faculty.',
            },
            {
              eyebrow: '02 · ACADEMIC',
              drawing: 'printing' as MiniDrawingName,
              accent: 'navy' as CardAccentTone,
              title: 'Printing & Academic Runs',
              desc: 'Need handouts or past questions printed before a lecture? Dispatch a verified Runner in seconds.',
            },
            {
              eyebrow: '03 · QUEUE',
              drawing: 'queue' as MiniDrawingName,
              accent: 'amber' as CardAccentTone,
              title: 'Clearance & Admin Lines',
              desc: 'Save study hours on long campus queues by hiring a student Runner to hold your spot.',
            },
            {
              eyebrow: '04 · PARCELS',
              drawing: 'delivery' as MiniDrawingName,
              accent: 'indigo' as CardAccentTone,
              title: 'Gate & Hostel Deliveries',
              desc: 'Meet dispatch riders at the campus gate and have packages brought directly to your door.',
            },
          ].map((item) => (
            <ErListingCard
              key={item.title}
              eyebrow={item.eyebrow}
              title={item.title}
              description={item.desc}
              drawing={item.drawing}
              accent={item.accent}
              padding="lg"
            />
          ))}
        </div>
      </main>
    </div>
  );
}
