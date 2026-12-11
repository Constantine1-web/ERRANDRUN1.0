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
import { ThemeToggle } from '@/components/ThemeToggle';
import { formatCurrency } from '@/utils/pricing';

export type ShellMode = 'requester' | 'runner';

export interface ErShellProps {
  mode: ShellMode;
  onModeSwitch: (target: ShellMode) => void;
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
    { label: 'Favorites', href: '/dashboard/favorites' },
    { label: 'Help & Support', href: '/dashboard/support' },
    { label: 'Settings', href: '/dashboard/settings' },
  ];

  const runnerNav: NavItem[] = [
    { label: 'Dashboard', href: '/dashboard/runner' },
    { label: 'Available Errands', href: '/dashboard/runner/tasks' },
    { label: 'My Tasks', href: '/dashboard/runner/track' },
    { label: 'Earnings', href: '/dashboard/wallet' },
    { label: 'Profile', href: '/dashboard/profile' },
    { label: 'Help & Support', href: '/dashboard/support' },
  ];

  const navItems = mode === 'runner' ? runnerNav : requesterNav;

  const isNavActive = (item: NavItem) => {
    if (pathname === item.href) return true;
    if (item.matchPrefix && pathname?.startsWith(item.matchPrefix)) return true;
    if (item.href === '/dashboard/errands' && pathname?.startsWith('/dashboard/errands')) return true;
    if (item.href === '/dashboard/runner/tasks' && pathname?.startsWith('/dashboard/runner/accepted')) return true;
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
                    ? 'bg-er-green text-er-navy font-semibold'
                    : 'text-er-navy-muted hover:text-er-inverse hover:bg-er-navy-elevated font-medium',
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
              className="w-full text-left rounded-er-card bg-[var(--sidebar-elevated)] hover:bg-[var(--sidebar-card)] border border-[var(--accent)] px-4 py-3.5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <span className="block text-xs text-[var(--sidebar-text)]">Earn on campus</span>
              <span className="block text-[15px] font-bold text-[var(--sidebar-text-strong)] mt-0.5">Switch Now</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleRunnerOnline}
              className="w-full text-left rounded-er-card bg-[var(--sidebar-elevated)] hover:bg-[var(--sidebar-card)] border border-[var(--accent)] px-4 py-3.5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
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
          <aside className="w-[260px] bg-[var(--sidebar-bg)] text-[var(--sidebar-text-strong)] border-r border-[var(--border-sidebar)] px-4 py-6 flex flex-col h-full">
            <div className="flex items-center justify-between px-2 mb-6">
              <Wordmark spaced />
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-er-control text-er-navy-muted hover:text-er-inverse"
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
                      active ? 'bg-er-green text-er-navy font-semibold' : 'text-er-navy-muted hover:text-er-inverse font-medium',
                    ].join(' ')}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="pt-4">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onModeSwitch(mode === 'requester' ? 'runner' : 'requester');
                }}
                className="w-full text-left rounded-er-card bg-er-navy-elevated px-4 py-3.5 text-sm font-semibold text-er-inverse"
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
          <div className="max-w-[1120px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-er-control border border-er-border bg-er-surface text-er-text"
              >
                <Menu className="w-5 h-5" />
              </button>
              <span className="text-sm font-medium text-er-muted">{campusLabel}</span>
            </div>

            {!hideTopRightControls && (
              <div className="flex items-center gap-2.5 sm:gap-3">
                {/* Day / Night Segmented Switch */}
                <ThemeToggle variant="segmented" />

                {/* Request / Runner Mode Segmented Switch */}
                <div
                  role="group"
                  aria-label="Mode switcher"
                  className="hidden sm:inline-flex items-center rounded-er-control border border-[var(--border)] bg-[var(--surface)] p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => onModeSwitch('requester')}
                    aria-pressed={mode === 'requester'}
                    className={[
                      'min-h-[36px] px-3.5 rounded-er-badge text-xs font-semibold transition-colors',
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
                      'min-h-[36px] px-3.5 rounded-er-badge text-xs font-semibold transition-colors',
                      mode === 'runner'
                        ? 'bg-[var(--seg-active-bg)] text-[var(--seg-active-text)]'
                        : 'text-[var(--text)] hover:bg-[var(--surface-hover)]',
                    ].join(' ')}
                  >
                    Runner
                  </button>
                </div>

                {/* Wallet Chip */}
                <Link
                  href="/dashboard/wallet"
                  aria-label="Wallet balance"
                  className="min-h-[40px] px-3.5 rounded-er-control bg-[var(--surface)] border border-[var(--border)] inline-flex items-center font-mono text-xs sm:text-sm font-bold text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors"
                >
                  {walletBalance === null ? (
                    <ErSkeleton className="h-4 w-14" />
                  ) : (
                    formatCurrency(walletBalance)
                  )}
                </Link>

                {/* User Initials Avatar */}
                <Link
                  href="/dashboard/profile"
                  aria-label="Student profile"
                  className="w-10 h-10 rounded-full bg-[var(--avatar-bg)] text-[var(--avatar-text)] inline-flex items-center justify-center text-xs font-bold transition-colors"
                >
                  {userInitials}
                </Link>
              </div>
            )}
          </div>
        </header>

        {/* Page Content (>=32px desktop main-area padding) */}
        <main className="flex-1 w-full max-w-[1120px] mx-auto px-4 sm:px-8 py-6 pb-24 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 bg-[var(--sidebar-bg)] text-[var(--sidebar-text-strong)] border-t border-[var(--border-sidebar)] px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
        style={{ zIndex: 'var(--z-sidebar)' }}
      >
        <div className="flex items-center justify-around max-w-md mx-auto gap-1">
          {mode === 'requester' ? (
            <>
              <Link
                href="/dashboard/user"
                aria-current={pathname === '/dashboard/user' ? 'page' : undefined}
                className={`min-h-[44px] px-2 flex flex-col items-center justify-center text-[11px] transition-colors ${
                  pathname === '/dashboard/user'
                    ? 'text-[var(--accent)] font-bold'
                    : 'text-er-navy-muted hover:text-er-inverse font-medium'
                }`}
              >
                <Home className="w-4 h-4 mb-0.5" aria-hidden="true" />
                Home
              </Link>
              <Link
                href="/dashboard/errands"
                aria-current={pathname?.startsWith('/dashboard/errands') && pathname !== '/dashboard/errands/new' ? 'page' : undefined}
                className={`min-h-[44px] px-2 flex flex-col items-center justify-center text-[11px] transition-colors ${
                  pathname?.startsWith('/dashboard/errands') && pathname !== '/dashboard/errands/new'
                    ? 'text-[var(--accent)] font-bold'
                    : 'text-er-navy-muted hover:text-er-inverse font-medium'
                }`}
              >
                <ListChecks className="w-4 h-4 mb-0.5" aria-hidden="true" />
                Activity
              </Link>
              <Link
                href="/dashboard/errands/new"
                className="min-h-[44px] px-4 rounded-er-control bg-er-green text-er-navy inline-flex items-center justify-center gap-1 text-xs font-bold er-btn-primary"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                New
              </Link>
              <Link
                href="/dashboard/wallet"
                aria-current={pathname === '/dashboard/wallet' ? 'page' : undefined}
                className={`min-h-[44px] px-2 flex flex-col items-center justify-center text-[11px] transition-colors ${
                  pathname === '/dashboard/wallet'
                    ? 'text-[var(--accent)] font-bold'
                    : 'text-er-navy-muted hover:text-er-inverse font-medium'
                }`}
              >
                <Wallet className="w-4 h-4 mb-0.5" aria-hidden="true" />
                Wallet
              </Link>
              <Link
                href="/dashboard/messages"
                aria-current={pathname === '/dashboard/messages' ? 'page' : undefined}
                className={`relative min-h-[44px] px-2 flex flex-col items-center justify-center text-[11px] transition-colors ${
                  pathname === '/dashboard/messages'
                    ? 'text-[var(--accent)] font-bold'
                    : 'text-er-navy-muted hover:text-er-inverse font-medium'
                }`}
              >
                <MessageSquare className="w-4 h-4 mb-0.5" aria-hidden="true" />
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
                className={`min-h-[44px] px-2 flex flex-col items-center justify-center text-[11px] transition-colors ${
                  pathname === '/dashboard/runner'
                    ? 'text-[var(--accent)] font-bold'
                    : 'text-er-navy-muted hover:text-er-inverse font-medium'
                }`}
              >
                <Compass className="w-4 h-4 mb-0.5" aria-hidden="true" />
                Dashboard
              </Link>
              <Link
                href="/dashboard/runner/tasks"
                aria-current={pathname?.startsWith('/dashboard/runner/tasks') ? 'page' : undefined}
                className={`min-h-[44px] px-2 flex flex-col items-center justify-center text-[11px] transition-colors ${
                  pathname?.startsWith('/dashboard/runner/tasks')
                    ? 'text-[var(--accent)] font-bold'
                    : 'text-er-navy-muted hover:text-er-inverse font-medium'
                }`}
              >
                <ListChecks className="w-4 h-4 mb-0.5" aria-hidden="true" />
                Tasks
              </Link>
              <button
                type="button"
                onClick={onToggleRunnerOnline}
                className="min-h-[44px] px-4 rounded-er-control bg-er-green text-er-navy inline-flex items-center justify-center text-xs font-bold er-btn-primary"
              >
                {isRunnerOnline ? 'On duty' : 'Go online'}
              </button>
              <Link
                href="/dashboard/wallet"
                aria-current={pathname === '/dashboard/wallet' ? 'page' : undefined}
                className={`min-h-[44px] px-2 flex flex-col items-center justify-center text-[11px] transition-colors ${
                  pathname === '/dashboard/wallet'
                    ? 'text-[var(--accent)] font-bold'
                    : 'text-er-navy-muted hover:text-er-inverse font-medium'
                }`}
              >
                <Wallet className="w-4 h-4 mb-0.5" aria-hidden="true" />
                Earnings
              </Link>
              <Link
                href="/dashboard/messages"
                aria-current={pathname === '/dashboard/messages' ? 'page' : undefined}
                className={`relative min-h-[44px] px-2 flex flex-col items-center justify-center text-[11px] transition-colors ${
                  pathname === '/dashboard/messages'
                    ? 'text-[var(--accent)] font-bold'
                    : 'text-er-navy-muted hover:text-er-inverse font-medium'
                }`}
              >
                <MessageSquare className="w-4 h-4 mb-0.5" aria-hidden="true" />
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
