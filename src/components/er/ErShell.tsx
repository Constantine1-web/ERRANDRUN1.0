'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  ListChecks,
  Wallet,
  MessageSquare,
  Plus,
  User,
  Menu,
  X,
  Compass,
} from 'lucide-react';
import { Wordmark } from './Wordmark';
import { ErSkeleton } from './ErSkeleton';
import { ErNotificationBell } from './ErNotificationBell';
import { ThemeToggle } from '@/components/ThemeToggle';
import { formatCurrency } from '@/utils/pricing';

export type ShellMode = 'requester' | 'runner';

export interface ErShellProps {
  mode: ShellMode;
  onModeSwitch: (target: ShellMode) => void;
  userId?: string;
  walletBalance?: number | null;
  userInitials?: string;
  unreadMessages?: number;
  isRunnerOnline?: boolean;
  onToggleRunnerOnline?: () => void;
  campusLabel?: string;
  hideTopRightControls?: boolean;
  children: React.ReactNode;
}

interface NavItem {
  label: string;
  href: string;
  matchPrefix?: string;
}

export function ErShell({
  mode,
  onModeSwitch,
  userId,
  walletBalance = 0,
  userInitials = 'ER',
  unreadMessages = 0,
  isRunnerOnline = true,
  onToggleRunnerOnline,
  campusLabel = 'UniUyo Campus',
  hideTopRightControls = false,
  children,
}: ErShellProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const requesterNav: NavItem[] = [
    { label: 'Home', href: '/dashboard/user' },
    { label: 'Activity', href: '/dashboard/errands', matchPrefix: '/dashboard/user/errand' },
    { label: 'Wallet', href: '/dashboard/wallet' },
    { label: unreadMessages > 0 ? `Messages (${unreadMessages})` : 'Messages', href: '/dashboard/messages' },
    { label: 'Help & Support', href: '/dashboard/support' },
    { label: 'Settings', href: '/dashboard/settings' },
  ];

  const runnerNav: NavItem[] = [
    { label: 'Available Errands', href: '/dashboard/runner' },
    { label: 'My Errands', href: '/dashboard/runner/tasks' },
    { label: 'Earnings', href: '/dashboard/wallet' },
    { label: 'Profile', href: '/dashboard/profile' },
    { label: 'Help & Support', href: '/dashboard/support' },
  ];

  const navItems = mode === 'runner' ? runnerNav : requesterNav;

  const isNavActive = (item: NavItem) => {
    if (pathname === item.href) return true;
    if (item.matchPrefix && pathname?.startsWith(item.matchPrefix)) return true;
    if (item.href === '/dashboard/errands' && pathname?.startsWith('/dashboard/errands')) return true;
    if (
      item.href === '/dashboard/runner/tasks' &&
      (pathname?.startsWith('/dashboard/runner/tasks') ||
        pathname?.startsWith('/dashboard/runner/accepted') ||
        pathname?.startsWith('/dashboard/runner/track'))
    ) {
      return true;
    }
    return false;
  };

  return (
    <div className="min-h-screen flex bg-er-bg text-er-text">
      {/* Desktop Fixed Left Sidebar (242px, --sidebar-bg + 1px --border-sidebar) */}
      <aside
        className="hidden lg:flex lg:flex-col lg:w-[242px] lg:fixed lg:inset-y-0 lg:left-0 bg-[var(--sidebar-bg)] text-[var(--sidebar-text-strong)] border-r border-[var(--border-sidebar)] px-4 py-6"
        style={{ zIndex: 'var(--z-sidebar)' }}
      >
        <Link
          href={mode === 'runner' ? '/dashboard/runner' : '/dashboard/user'}
          className="px-3 mb-7 inline-flex items-center w-fit"
        >
          <Wordmark spaced />
        </Link>

        <nav aria-label="Main navigation" className="flex-1 space-y-1.5">
          {navItems.map((item) => {
            const active = isNavActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={[
                  'flex items-center min-h-[44px] px-4 rounded-er-control text-[15px] transition-colors',
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-text)] font-semibold'
                    : 'text-[var(--sidebar-text)] hover:text-[var(--sidebar-text-strong)] hover:bg-[var(--sidebar-hover)] font-medium',
                ].join(' ')}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Sidebar Bottom Action Card */}
        <div className="pt-4">
          {mode === 'requester' ? (
            <button
              type="button"
              onClick={() => onModeSwitch('runner')}
              className="w-full text-left rounded-er-card bg-[var(--sidebar-card-bg)] hover:bg-[var(--sidebar-card-hover)] border border-[var(--accent)] px-4 py-3.5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <span className="block text-xs text-[var(--sidebar-text)]">Earn on campus</span>
              <span className="block text-[15px] font-bold text-[var(--sidebar-text-strong)] mt-0.5">Switch Now</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleRunnerOnline}
              className="w-full text-left rounded-er-card bg-[var(--sidebar-card-bg)] hover:bg-[var(--sidebar-card-hover)] border border-[var(--accent)] px-4 py-3.5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <span className="block text-[15px] font-semibold text-[var(--sidebar-text-strong)]">
                {isRunnerOnline ? 'Go offline' : 'Go online'}
              </span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 lg:hidden flex"
          style={{ backgroundColor: 'var(--backdrop)', zIndex: 'var(--z-modal)' }}
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <aside className="w-[260px] max-w-[85vw] bg-[var(--sidebar-bg)] text-[var(--sidebar-text-strong)] border-r border-[var(--border-sidebar)] px-4 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] flex flex-col h-[100dvh] overflow-y-auto">
            <div className="flex items-center justify-between px-2 mb-6">
              <Wordmark spaced />
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-er-control text-[var(--sidebar-text)] hover:text-[var(--sidebar-text-strong)] hover:bg-[var(--sidebar-hover)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="flex-1 space-y-1.5">
              {navItems.map((item) => {
                const active = isNavActive(item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={[
                      'flex items-center min-h-[44px] px-4 rounded-er-control text-[15px]',
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-text)] font-semibold'
                        : 'text-[var(--sidebar-text)] hover:text-[var(--sidebar-text-strong)] hover:bg-[var(--sidebar-hover)] font-medium',
                    ].join(' ')}
                  >
                    {item.label}
                  </Link>
                );
              })}
              {mode === 'requester' && (
                <Link
                  href="/dashboard/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className={[
                    'flex items-center gap-2 min-h-[44px] px-4 rounded-er-control text-[15px]',
                    pathname === '/dashboard/profile'
                      ? 'bg-[var(--accent)] text-[var(--accent-text)] font-semibold'
                      : 'text-[var(--sidebar-text)] hover:text-[var(--sidebar-text-strong)] hover:bg-[var(--sidebar-hover)] font-medium',
                  ].join(' ')}
                >
                  <User className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Profile &amp; Account
                </Link>
              )}
            </nav>
            <div className="pt-4">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onModeSwitch(mode === 'requester' ? 'runner' : 'requester');
                }}
                className="w-full text-left rounded-er-card bg-[var(--sidebar-card-bg)] hover:bg-[var(--sidebar-card-hover)] border border-[var(--border-sidebar)] px-4 py-3.5 text-sm font-semibold text-[var(--sidebar-text-strong)]"
              >
                {mode === 'requester' ? 'Switch to Runner mode' : 'Switch to Request mode'}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-[242px]">
        {/* Top Bar (sticky, 90% --page-bg, blur, 1px --border, scroll shadow) */}
        <header className={`sticky top-0 er-topbar ${scrolled ? 'er-topbar-scrolled' : ''}`}>
          {/* Primary Row */}
          <div className="max-w-[1120px] mx-auto px-3 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden min-h-[44px] min-w-[44px] shrink-0 inline-flex items-center justify-center rounded-er-control border border-er-border bg-er-surface text-er-text hover:bg-er-surface-hover transition-colors"
              >
                <Menu className="w-5 h-5" aria-hidden="true" />
              </button>
              <span className="text-sm font-medium text-er-muted whitespace-nowrap truncate">
                {campusLabel}
              </span>
            </div>

            {!hideTopRightControls && (
              <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                {/* Desktop/Tablet Inline Controls (>=768px) */}
                <div className="hidden md:flex items-center gap-3 shrink-0">
                  {/* Day / Night Segmented Switch */}
                  <ThemeToggle variant="segmented" />

                  {/* Request / Runner Mode Segmented Switch */}
                  <div
                    role="group"
                    aria-label="Mode switcher"
                    className="inline-flex items-center shrink-0 rounded-er-control border border-[var(--border)] bg-[var(--surface)] p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => onModeSwitch('requester')}
                      aria-pressed={mode === 'requester'}
                      className={[
                        'min-h-[36px] px-3.5 rounded-er-badge text-xs font-semibold whitespace-nowrap shrink-0 transition-colors',
                        mode === 'requester'
                          ? 'bg-[var(--seg-active-bg)] text-[var(--seg-active-text)]'
                          : 'text-[var(--text)] hover:bg-[var(--surface-hover)]',
                      ].join(' ')}
                    >
                      Request
                    </button>
                    <button
                      type="button"
                      onClick={() => onModeSwitch('runner')}
                      aria-pressed={mode === 'runner'}
                      className={[
                        'min-h-[36px] px-3.5 rounded-er-badge text-xs font-semibold whitespace-nowrap shrink-0 transition-colors',
                        mode === 'runner'
                          ? 'bg-[var(--seg-active-bg)] text-[var(--seg-active-text)]'
                          : 'text-[var(--text)] hover:bg-[var(--surface-hover)]',
                      ].join(' ')}
                    >
                      Runner
                    </button>
                  </div>

                  {/* Wallet Chip (Runner mode only; Customer wallet lives under /dashboard/wallet) */}
                  {mode === 'runner' && (
                    <Link
                      href="/dashboard/wallet"
                      aria-label="Wallet balance"
                      className="min-h-[40px] px-3.5 rounded-er-control bg-[var(--surface)] border border-[var(--border)] inline-flex items-center shrink-0 whitespace-nowrap font-mono text-sm font-bold text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      {walletBalance === null ? (
                        <ErSkeleton className="h-4 w-14" />
                      ) : (
                        formatCurrency(walletBalance)
                      )}
                    </Link>
                  )}
                </div>

                {/* Notifications Bell (always visible on mobile & desktop, 44px touch target) */}
                <ErNotificationBell userId={userId} mode={mode} />

                {/* User Initials Avatar (hidden on mobile requester view; retained for runner & desktop) */}
                <Link
                  href="/dashboard/profile"
                  aria-label={mode === 'runner' ? 'Runner profile' : 'Student profile'}
                  className={[
                    mode === 'requester' ? 'hidden lg:inline-flex' : 'inline-flex',
                    'w-11 h-11 md:w-10 md:h-10 shrink-0 rounded-full bg-[var(--avatar-bg)] text-[var(--avatar-text)] items-center justify-center text-xs font-bold uppercase leading-none tracking-tight select-none transition-colors',
                  ].join(' ')}
                >
                  {userInitials}
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Secondary Utility Row (<768px): Day/Night + Mode Switch (or Runner Wallet Chip) */}
          {!hideTopRightControls && (
            <div className="md:hidden border-t border-[var(--border)]/60">
              <div className="max-w-[1120px] mx-auto px-3 sm:px-8 py-2 flex items-center justify-between gap-2 flex-wrap">
                <ThemeToggle variant="segmented" />
                {mode === 'runner' ? (
                  <Link
                    href="/dashboard/wallet"
                    aria-label="Wallet balance"
                    className="min-h-[44px] px-3.5 rounded-er-control bg-[var(--surface)] border border-[var(--border)] inline-flex items-center shrink-0 whitespace-nowrap font-mono text-sm font-bold text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors"
                  >
                    {walletBalance === null ? (
                      <ErSkeleton className="h-4 w-14" />
                    ) : (
                      formatCurrency(walletBalance)
                    )}
                  </Link>
                ) : (
                  <div
                    role="group"
                    aria-label="Mode switcher"
                    className="inline-flex items-center shrink-0 rounded-er-control border border-[var(--border)] bg-[var(--surface)] p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => onModeSwitch('requester')}
                      aria-pressed={mode === 'requester'}
                      className="min-h-[36px] px-2.5 rounded-er-badge text-xs font-semibold whitespace-nowrap shrink-0 bg-[var(--seg-active-bg)] text-[var(--seg-active-text)] transition-colors"
                    >
                      Request
                    </button>
                    <button
                      type="button"
                      onClick={() => onModeSwitch('runner')}
                      aria-pressed={false}
                      className="min-h-[36px] px-2.5 rounded-er-badge text-xs font-semibold whitespace-nowrap shrink-0 text-er-text hover:bg-er-surface-hover transition-colors"
                    >
                      Runner
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </header>

        {/* Page Content (>=32px desktop main-area padding, dynamic bottom clearance above fixed mobile nav) */}
        <main className="flex-1 w-full max-w-[1120px] mx-auto px-3 sm:px-8 py-5 sm:py-6 pb-[calc(var(--er-bottom-nav-height)+env(safe-area-inset-bottom)+1.5rem)] lg:pb-12">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 bg-[var(--sidebar-bg)] text-[var(--sidebar-text-strong)] border-t border-[var(--border-sidebar)] pb-[env(safe-area-inset-bottom)]"
        style={{ zIndex: 'var(--z-sidebar)' }}
      >
        <div className="grid grid-cols-5 items-center max-w-md mx-auto gap-0.5 sm:gap-1 min-h-[70px] px-1.5 sm:px-2 py-1.5">
          {mode === 'requester' ? (
            <>
              <Link
                href="/dashboard/user"
                aria-current={pathname === '/dashboard/user' ? 'page' : undefined}
                className={`min-h-[44px] px-1 flex flex-col items-center justify-center text-[11px] leading-tight whitespace-nowrap transition-colors ${
                  pathname === '/dashboard/user'
                    ? 'text-[var(--link)] font-bold'
                    : 'text-[var(--sidebar-text)] hover:text-[var(--sidebar-text-strong)] font-medium'
                }`}
              >
                <Home className="w-4 h-4 mb-1 shrink-0" aria-hidden="true" />
                Home
              </Link>
              <Link
                href="/dashboard/errands"
                aria-current={pathname?.startsWith('/dashboard/errands') && pathname !== '/dashboard/errands/new' ? 'page' : undefined}
                className={`min-h-[44px] px-1 flex flex-col items-center justify-center text-[11px] leading-tight whitespace-nowrap transition-colors ${
                  pathname?.startsWith('/dashboard/errands') && pathname !== '/dashboard/errands/new'
                    ? 'text-[var(--link)] font-bold'
                    : 'text-[var(--sidebar-text)] hover:text-[var(--sidebar-text-strong)] font-medium'
                }`}
              >
                <ListChecks className="w-4 h-4 mb-1 shrink-0" aria-hidden="true" />
                Activity
              </Link>
              <Link
                href="/dashboard/errands/new"
                className="min-h-[44px] px-2 sm:px-3 rounded-er-control bg-[var(--accent)] text-[var(--accent-text)] inline-flex items-center justify-center gap-1 text-xs font-bold whitespace-nowrap er-btn-primary"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                New
              </Link>
              <Link
                href="/dashboard/wallet"
                aria-current={pathname === '/dashboard/wallet' ? 'page' : undefined}
                className={`min-h-[44px] px-1 flex flex-col items-center justify-center text-[11px] leading-tight whitespace-nowrap transition-colors ${
                  pathname === '/dashboard/wallet'
                    ? 'text-[var(--link)] font-bold'
                    : 'text-[var(--sidebar-text)] hover:text-[var(--sidebar-text-strong)] font-medium'
                }`}
              >
                <Wallet className="w-4 h-4 mb-1 shrink-0" aria-hidden="true" />
                Wallet
              </Link>
              <Link
                href="/dashboard/messages"
                aria-current={pathname === '/dashboard/messages' ? 'page' : undefined}
                className={`relative min-h-[44px] px-1 flex flex-col items-center justify-center text-[11px] leading-tight whitespace-nowrap transition-colors ${
                  pathname === '/dashboard/messages'
                    ? 'text-[var(--link)] font-bold'
                    : 'text-[var(--sidebar-text)] hover:text-[var(--sidebar-text-strong)] font-medium'
                }`}
              >
                <MessageSquare className="w-4 h-4 mb-1 shrink-0" aria-hidden="true" />
                Messages
                {unreadMessages > 0 && (
                  <span className="absolute top-0.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--accent)] text-[var(--accent-text)] text-[10px] font-bold flex items-center justify-center">
                    {unreadMessages > 9 ? '9+' : unreadMessages}
                  </span>
                )}
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/dashboard/runner"
                aria-current={pathname === '/dashboard/runner' ? 'page' : undefined}
                className={`min-h-[44px] px-1 flex flex-col items-center justify-center text-[11px] leading-tight whitespace-nowrap transition-colors ${
                  pathname === '/dashboard/runner'
                    ? 'text-[var(--link)] font-bold'
                    : 'text-[var(--sidebar-text)] hover:text-[var(--sidebar-text-strong)] font-medium'
                }`}
              >
                <Compass className="w-4 h-4 mb-1 shrink-0" aria-hidden="true" />
                Home
              </Link>
              <Link
                href="/dashboard/runner/tasks"
                aria-current={
                  pathname?.startsWith('/dashboard/runner/tasks') ||
                  pathname?.startsWith('/dashboard/runner/accepted') ||
                  pathname?.startsWith('/dashboard/runner/track')
                    ? 'page'
                    : undefined
                }
                className={`min-h-[44px] px-0.5 flex flex-col items-center justify-center text-[10px] sm:text-[11px] leading-tight whitespace-nowrap transition-colors ${
                  pathname?.startsWith('/dashboard/runner/tasks') ||
                  pathname?.startsWith('/dashboard/runner/accepted') ||
                  pathname?.startsWith('/dashboard/runner/track')
                    ? 'text-[var(--link)] font-bold'
                    : 'text-[var(--sidebar-text)] hover:text-[var(--sidebar-text-strong)] font-medium'
                }`}
              >
                <ListChecks className="w-4 h-4 mb-1 shrink-0" aria-hidden="true" />
                My Errands
              </Link>
              <button
                type="button"
                onClick={onToggleRunnerOnline}
                className="min-h-[44px] px-1.5 sm:px-3 rounded-er-control bg-[var(--accent)] text-[var(--accent-text)] inline-flex items-center justify-center text-[11px] sm:text-xs font-bold whitespace-nowrap er-btn-primary"
              >
                {isRunnerOnline ? 'On duty' : 'Online'}
              </button>
              <Link
                href="/dashboard/wallet"
                aria-current={pathname === '/dashboard/wallet' ? 'page' : undefined}
                className={`min-h-[44px] px-1 flex flex-col items-center justify-center text-[11px] leading-tight whitespace-nowrap transition-colors ${
                  pathname === '/dashboard/wallet'
                    ? 'text-[var(--link)] font-bold'
                    : 'text-[var(--sidebar-text)] hover:text-[var(--sidebar-text-strong)] font-medium'
                }`}
              >
                <Wallet className="w-4 h-4 mb-1 shrink-0" aria-hidden="true" />
                Wallet
              </Link>
              <Link
                href="/dashboard/messages"
                aria-current={pathname === '/dashboard/messages' ? 'page' : undefined}
                className={`relative min-h-[44px] px-1 flex flex-col items-center justify-center text-[11px] leading-tight whitespace-nowrap transition-colors ${
                  pathname === '/dashboard/messages'
                    ? 'text-[var(--link)] font-bold'
                    : 'text-[var(--sidebar-text)] hover:text-[var(--sidebar-text-strong)] font-medium'
                }`}
              >
                <MessageSquare className="w-4 h-4 mb-1 shrink-0" aria-hidden="true" />
                Messages
                {unreadMessages > 0 && (
                  <span className="absolute top-0.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--accent)] text-[var(--accent-text)] text-[10px] font-bold flex items-center justify-center">
                    {unreadMessages > 9 ? '9+' : unreadMessages}
                  </span>
                )}
              </Link>
            </>
          )}
        </div>
      </nav>
    </div>
  );
}
