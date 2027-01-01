'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useTheme } from 'next-themes';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  Eye,
  Menu,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { authFetch } from '@/lib/apiClient';
import { formatCurrency } from '@/utils/pricing';
import { FinancialLedgerHub } from '@/components/admin/FinancialLedgerHub';
import {
  ErBadge,
  ErButton,
  ErCard,
  ErFilterTabs,
  ErFormField,
  ErInput,
  ErListingCard,
  ErModal,
  ErSkeleton,
  ErSkeletonAdminOverview,
  ErSkeletonListRows,
  ErTextarea,
  Wordmark,
  mapErrandStatusToBadge,
} from '@/components/er';

interface RunnerApp {
  id: string;
  user_id: string;
  reg_number: string;
  campus_record_checked: boolean;
  transport_method: string;
  availability_schedule: Record<string, string[]>;
  document_proof_url: string;
  face_verification_url?: string | null;
  idSignedUrl?: string | null;
  selfieSignedUrl?: string | null;
  status: 'pending' | 'approved' | 'denied';
  admin_notes?: string;
  created_at: string;
  profiles?: {
    id: string;
    full_name: string;
    student_id: string;
    phone_number: string;
    role: string;
    account_status?: string;
    verification_status: string;
    avatar_url?: string;
  };
}

interface ErrandRecord {
  id: string;
  title: string;
  description: string;
  category: string;
  pickup_location: string;
  delivery_location: string;
  total_fee: number;
  item_budget?: number;
  platform_fee: number;
  runner_amount: number;
  status: string;
  priority: string;
  created_at: string;
  requester?: { id: string; full_name: string; phone_number: string; student_id: string };
  runner?: { id: string; full_name: string; phone_number: string; student_id: string; rating?: number };
}

interface DisputeRecord {
  id: string;
  errand_id: string;
  reason: string;
  description: string;
  status: 'open' | 'under_review' | 'resolved' | 'closed';
  resolution_type?: string;
  resolution_amount?: number;
  admin_notes?: string;
  created_at: string;
  initiator?: { id: string; full_name: string; phone_number: string };
  respondent?: { id: string; full_name: string; phone_number: string };
  errand?: {
    id: string;
    title: string;
    total_fee: number;
    status: string;
    delivery_pin?: string;
    pickup_photo_url?: string;
    dropoff_photo_url?: string;
  };
}

interface UserProfile {
  id: string;
  full_name: string;
  student_id: string;
  phone_number: string;
  email: string;
  role: string;
  account_status?: string;
  verification_status: string;
  created_at: string;
  wallets?: { balance: number; total_earned: number; total_spent: number }[];
}

interface PayoutRecord {
  id: string;
  amount: number;
  status: string;
  created_at: string;
  profiles?: {
    full_name?: string;
    bank_name?: string;
    account_number?: string;
    account_name?: string;
  };
}

interface PlatformStats {
  totalErrands: number;
  completedCount: number;
  activeCount: number;
  totalRevenue: number;
  totalVolume: number;
  totalRunnerPayouts: number;
  totalRunners: number;
  pendingApplications: number;
  totalUsers: number;
}

type AdminSection =
  | 'overview'
  | 'verifications'
  | 'errands'
  | 'reports'
  | 'payouts'
  | 'ledger'
  | 'users';

function formatErrandCode(id: string): string {
  return `#ER-${id.slice(0, 4).toUpperCase()}`;
}

function AdminGuard({ children }: { children: React.ReactNode }) {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [signedInInfo, setSignedInInfo] = useState<{ email: string; role: string } | null>(null);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!active) return;
      if (!session) {
        window.location.replace('/login?next=%2Fdashboard%2Fadmin');
        return;
      }
      let prof: { role?: string; account_status?: string } | null = null;
      const fullRes = await supabase
        .from('profiles')
        .select('role, account_status')
        .eq('id', session.user.id)
        .maybeSingle();

      if (!fullRes.error) {
        prof = fullRes.data;
      } else {
        const baseRes = await supabase
          .from('profiles')
          .select('role')
          .eq('id', session.user.id)
          .maybeSingle();
        prof = baseRes.data;
      }

      if (!active) return;
      setSignedInInfo({
        email: session.user.email || 'Unknown',
        role: prof?.role || 'none',
      });
      setAuthorized(prof?.role === 'admin' && prof?.account_status !== 'suspended');
    }).catch(() => {
      if (active) setAuthorized(false);
    });
    return () => {
      active = false;
    };
  }, []);

  if (authorized === null) {
    return (
      <div className="min-h-screen bg-er-bg p-6 sm:p-10">
        <div className="max-w-[1160px] mx-auto">
          <ErSkeletonAdminOverview />
        </div>
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="min-h-screen bg-er-bg flex items-center justify-center p-6">
        <ErCard padding="lg" className="max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-er-danger-soft text-er-danger-text mx-auto flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold text-er-text">Access Restricted</h1>
          <p className="text-sm text-er-muted">
            Only verified platform administrators can enter the UniUyo Operations Center.
          </p>
          {signedInInfo && (
            <p className="text-xs font-mono text-er-muted rounded-er-control border border-er-border bg-[var(--surface-secondary)] px-3 py-2 break-all">
              Signed in as {signedInInfo.email} · role: {signedInInfo.role}
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
            <Link href="/dashboard/user" className="inline-block">
              <ErButton variant="primary">Back to Home</ErButton>
            </Link>
            <ErButton
              variant="secondary"
              onClick={async () => {
                await supabase.auth.signOut();
                window.location.href = '/login?next=%2Fdashboard%2Fadmin';
              }}
            >
              Switch account
            </ErButton>
          </div>
        </ErCard>
      </div>
    );
  }

  return <>{children}</>;
}

const PRIMARY_NAV: { id: AdminSection; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'verifications', label: 'Verifications' },
  { id: 'errands', label: 'Errands' },
  { id: 'reports', label: 'Reports' },
];

const OPS_NAV: { id: AdminSection; label: string }[] = [
  { id: 'payouts', label: 'Treasury Payouts' },
  { id: 'ledger', label: 'Financial Ledger' },
  { id: 'users', label: 'Users Directory' },
];

export default function AdminDashboard() {
  return (
    <AdminGuard>
      <AdminDashboardContent />
    </AdminGuard>
  );
}

function AdminDashboardContent() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [activeSection, setActiveSection] = useState<AdminSection>('overview');

  // Stats
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);

  // Runner Verification Queue
  const [appStatusFilter, setAppStatusFilter] = useState<'pending' | 'approved' | 'denied' | 'all'>('pending');
  const [applications, setApplications] = useState<RunnerApp[]>([]);
  const [loadingApps, setLoadingApps] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [inspectApp, setInspectApp] = useState<RunnerApp | null>(null);
  const [rejectTarget, setRejectTarget] = useState<RunnerApp | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Errands
  const [errands, setErrands] = useState<ErrandRecord[]>([]);
  const [errandStatusFilter, setErrandStatusFilter] = useState<string>('all');
  const [loadingErrands, setLoadingErrands] = useState(true);

  // Reports / Disputes
  const [disputes, setDisputes] = useState<DisputeRecord[]>([]);
  const [loadingDisputes, setLoadingDisputes] = useState(true);
  const [disputeNotes, setDisputeNotes] = useState<Record<string, string>>({});
  const [resolveTarget, setResolveTarget] = useState<DisputeRecord | null>(null);
  const [resolvingDispute, setResolvingDispute] = useState(false);

  // Payouts
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [loadingPayouts, setLoadingPayouts] = useState(false);
  const [processingPayoutId, setProcessingPayoutId] = useState<string | null>(null);

  // Users
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userRoleFilter, setUserRoleFilter] = useState<string>('all');
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userActionNotes, setUserActionNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    setMounted(true);
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // ── Fetchers ──────────────────────────────────────────────────────────────
  const fetchStats = useCallback(async () => {
    try {
      setLoadingStats(true);
      const res = await authFetch('/api/admin/stats');
      const data = await res.json();
      if (data.success) setStats(data.stats);
    } catch (err) {
      console.warn('Failed to fetch admin stats', err);
    } finally {
      setLoadingStats(false);
    }
  }, []);

  const fetchApplications = useCallback(async (statusOverride?: string) => {
    try {
      setLoadingApps(true);
      const status = statusOverride ?? appStatusFilter;
      const res = await authFetch(`/api/admin/runners?status=${status}`);
      const data = await res.json();
      if (data.success) setApplications(data.data || []);
    } catch {
      toast.error('Could not load runner applications');
    } finally {
      setLoadingApps(false);
    }
  }, [appStatusFilter]);

  const fetchErrands = useCallback(async (statusOverride?: string) => {
    try {
      setLoadingErrands(true);
      const status = statusOverride ?? errandStatusFilter;
      const res = await authFetch(`/api/admin/errands?status=${status}`);
      const data = await res.json();
      if (data.success) setErrands(data.data || []);
    } catch {
      toast.error('Could not load platform errands');
    } finally {
      setLoadingErrands(false);
    }
  }, [errandStatusFilter]);

  const fetchDisputes = useCallback(async () => {
    try {
      setLoadingDisputes(true);
      const res = await authFetch('/api/admin/disputes');
      const data = await res.json();
      if (data.success) setDisputes(data.data || []);
    } catch {
      toast.error('Failed to fetch reported issues');
    } finally {
      setLoadingDisputes(false);
    }
  }, []);

  const fetchPayouts = useCallback(async () => {
    setLoadingPayouts(true);
    try {
      const { data, error } = await supabase
        .from('transactions')
        .select('*, profiles(full_name, bank_name, account_number, account_name)')
        .eq('type', 'withdrawal')
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setPayouts((data as PayoutRecord[]) || []);
    } catch {
      toast.error('Failed to load pending payouts');
    } finally {
      setLoadingPayouts(false);
    }
  }, []);

  const fetchUsers = useCallback(async () => {
    try {
      setLoadingUsers(true);
      const res = await authFetch(
        `/api/admin/users?role=${userRoleFilter}${userSearchQuery ? `&search=${encodeURIComponent(userSearchQuery)}` : ''}`,
      );
      const data = await res.json();
      if (data.success) setUsers(data.data || []);
    } catch {
      toast.error('Could not load users');
    } finally {
      setLoadingUsers(false);
    }
  }, [userRoleFilter, userSearchQuery]);

  // Initial overview load
  useEffect(() => {
    fetchStats();
    fetchApplications('pending');
    fetchErrands('all');
    fetchDisputes();
  }, [fetchStats, fetchApplications, fetchErrands, fetchDisputes]);

  useEffect(() => {
    if (activeSection === 'verifications') fetchApplications();
    if (activeSection === 'errands') fetchErrands();
    if (activeSection === 'reports') fetchDisputes();
    if (activeSection === 'payouts') fetchPayouts();
    if (activeSection === 'users') fetchUsers();
  }, [activeSection, fetchApplications, fetchErrands, fetchDisputes, fetchPayouts, fetchUsers]);

  // ── Actions ───────────────────────────────────────────────────────────────
  const handleReview = async (app: RunnerApp, action: 'approve' | 'reject', notesOverride?: string) => {
    try {
      setProcessingId(app.id);
      const res = await authFetch('/api/admin/runners', {
        method: 'POST',
        body: JSON.stringify({
          applicationId: app.id,
          action: action === 'approve' ? 'approve' : 'deny',
          notes: notesOverride || '',
        }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result.error || 'Review failed');
      toast.success(action === 'approve' ? 'Runner verified and activated!' : 'Application rejected');
      setInspectApp(null);
      setRejectTarget(null);
      setRejectReason('');
      await Promise.all([fetchApplications(), fetchStats()]);
    } catch (error: any) {
      toast.error(error?.message || 'Action failed');
    } finally {
      setProcessingId(null);
    }
  };

  const openRejectPrompt = (app: RunnerApp) => {
    setRejectReason('');
    setRejectTarget(app);
  };

  const handleErrandAction = async (errandId: string, action: 'cancel' | 'complete' | 'unassign') => {
    try {
      const res = await authFetch('/api/admin/errands', {
        method: 'POST',
        body: JSON.stringify({ errandId, action }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Action failed');
      toast.success(data.message || 'Errand state updated');
      await Promise.all([fetchErrands(), fetchStats()]);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update errand');
    }
  };

  const handleResolveDispute = async (
    d: DisputeRecord,
    action: 'refund' | 'payout_runner' | 'no_action',
  ) => {
    setResolvingDispute(true);
    try {
      const res = await authFetch('/api/admin/disputes/resolve', {
        method: 'POST',
        body: JSON.stringify({
          disputeId: d.id,
          resolutionType: action,
          adminNotes: disputeNotes[d.id] || '',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Resolution failed');
      toast.success('Report marked resolved');
      setResolveTarget(null);
      await Promise.all([fetchDisputes(), fetchStats()]);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to resolve report');
    } finally {
      setResolvingDispute(false);
    }
  };

  const handleProcessPayout = async (transactionId: string) => {
    setProcessingPayoutId(transactionId);
    try {
      const res = await authFetch('/api/admin/payouts/process', {
        method: 'POST',
        body: JSON.stringify({ transactionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success('Payout transferred via Paystack');
      fetchPayouts();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to process payout');
    } finally {
      setProcessingPayoutId(null);
    }
  };

  const handleUserAction = async (
    userId: string,
    action: 'approve_student' | 'reject_student' | 'suspend_user' | 'reactivate_user',
  ) => {
    try {
      setProcessingId(userId);
      const reason = userActionNotes[userId] || '';
      if (['reject_student', 'suspend_user'].includes(action) && !reason) {
        toast.error('A reason is required for this action');
        return;
      }
      const res = await authFetch('/api/admin/users/action', {
        method: 'POST',
        body: JSON.stringify({ userId, action, reason }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Action failed');
      toast.success(data.message || 'User updated');
      fetchUsers();
      setUserActionNotes((prev) => ({ ...prev, [userId]: '' }));
    } catch (err: any) {
      toast.error(err?.message || 'Action failed');
    } finally {
      setProcessingId(null);
    }
  };

  // Derived Overview Metrics
  const pendingApps = useMemo(
    () => applications.filter((a) => a.status === 'pending'),
    [applications],
  );
  const openDisputes = useMemo(
    () => disputes.filter((d) => d.status === 'open' || d.status === 'under_review'),
    [disputes],
  );
  const heldInEscrow = useMemo(() => {
    const activeEscrow = errands
      .filter((e) => !['completed', 'cancelled'].includes(e.status))
      .reduce((acc, e) => acc + Number(e.total_fee || 0) + Number(e.item_budget || 0), 0);
    return activeEscrow > 0 ? activeEscrow : Number(stats?.totalVolume || 0);
  }, [errands, stats]);

  const isDark = mounted && resolvedTheme === 'dark';

  const renderSidebarNav = () => (
    <div className="flex flex-col h-full justify-between px-4 py-7">
      <div className="space-y-8">
        <div className="px-2 flex items-center justify-between">
          <Link href="/dashboard/admin" onClick={() => setActiveSection('overview')}>
            <Wordmark spaced />
          </Link>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-er-control text-[var(--sidebar-text)] hover:text-[var(--sidebar-text-strong)]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Admin navigation" className="space-y-1.5">
          {PRIMARY_NAV.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection(item.id);
                  setMobileNavOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                className={[
                  'w-full flex items-center justify-between min-h-[44px] px-4 rounded-[10px] text-[15px] font-medium transition-colors text-left',
                  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-text)] font-bold'
                    : 'text-[var(--sidebar-text)] hover:text-[var(--sidebar-text-strong)] hover:bg-[var(--sidebar-hover)]',
                ].join(' ')}
              >
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="pt-4 mt-4 border-t border-[var(--border-sidebar)] space-y-1">
            {OPS_NAV.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(item.id);
                    setMobileNavOpen(false);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={[
                    'w-full flex items-center justify-between min-h-[44px] px-4 rounded-[10px] text-[14px] font-medium transition-colors text-left',
                    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-text)] font-bold'
                      : 'text-[var(--sidebar-text)] hover:text-[var(--sidebar-text-strong)] hover:bg-[var(--sidebar-hover)]',
                  ].join(' ')}
                >
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      <Link
        href="/dashboard/user"
        className="block rounded-er-card bg-[var(--sidebar-card-bg)] border border-[var(--accent)]/60 p-4 hover:bg-[var(--sidebar-card-hover)] transition-colors"
      >
        <p className="text-[13px] text-[var(--sidebar-text)]">Student view</p>
        <p className="text-[15px] font-bold text-[var(--sidebar-text-strong)] mt-0.5">Back to campus app</p>
      </Link>
    </div>
  );

  return (
      <div className="min-h-screen bg-er-bg text-er-text flex">
        {/* Desktop Fixed Navy Sidebar (242px) */}
        <aside className="hidden lg:block fixed inset-y-0 left-0 w-[242px] bg-[var(--sidebar-bg)] border-r border-[var(--border-sidebar)] z-[var(--z-sidebar)]">
          {renderSidebarNav()}
        </aside>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-[var(--z-modal)] lg:hidden flex">
            <div
              className="fixed inset-0 bg-[var(--backdrop)]"
              onClick={() => setMobileNavOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative w-[264px] max-w-[85vw] bg-[var(--sidebar-bg)] border-r border-[var(--border-sidebar)] h-[100dvh] overflow-y-auto shadow-[var(--shadow-modal)] z-10 pb-[env(safe-area-inset-bottom)]">
              {renderSidebarNav()}
            </aside>
          </div>
        )}

        {/* Main Content */}
        <div className="flex-1 lg:pl-[242px] min-w-0 flex flex-col">
          {/* Top Bar */}
          <header
            className={[
              'sticky top-0 z-[var(--z-topbar)] bg-[var(--topbar-bg)] backdrop-blur-md border-b border-[var(--border)] transition-shadow',
              scrolled ? 'shadow-[var(--shadow-topbar)]' : '',
            ].join(' ')}
          >
            <div className="max-w-[1160px] mx-auto w-full px-4 sm:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  aria-label="Open navigation menu"
                  onClick={() => setMobileNavOpen(true)}
                  className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 inline-flex items-center justify-center rounded-er-control text-er-text hover:bg-er-surface-hover"
                >
                  <Menu className="w-5 h-5" aria-hidden="true" />
                </button>
                <span className="text-sm font-medium text-er-muted truncate">
                  UniUyo Campus · Admin
                </span>
              </div>

              <ErButton
                variant="secondary"
                size="sm"
                aria-pressed={isDark}
                aria-label={isDark ? 'Switch to day mode' : 'Switch to night mode'}
                onClick={() => setTheme(isDark ? 'light' : 'dark')}
                className="shrink-0 whitespace-nowrap"
              >
                {isDark ? 'Switch to Day' : 'Switch to Night'}
              </ErButton>
            </div>
          </header>

          {/* Main Container */}
          <main className="flex-1 max-w-[1160px] mx-auto w-full px-4 sm:px-8 py-6 sm:py-8 space-y-6">
            {/* ── OVERVIEW (PDF Page 9) ── */}
            {activeSection === 'overview' && (
              <>
                <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
                  Overview
                </h1>

                {/* 4 KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <ErCard variant="navy" padding="md">
                    <p className="text-xs font-medium text-[var(--featured-muted)]">Held in escrow</p>
                    <p className="font-mono text-2xl sm:text-[28px] font-bold text-[var(--featured-text)] mt-2">
                      {loadingStats ? <ErSkeleton className="h-8 w-28" /> : formatCurrency(heldInEscrow)}
                    </p>
                  </ErCard>

                  <ErListingCard
                    eyebrow="OPERATIONS"
                    title="Active errands"
                    drawing="runner"
                    accent="emerald"
                    padding="md"
                  >
                    <p className="font-mono text-2xl sm:text-[28px] font-bold text-er-text">
                      {loadingStats ? <ErSkeleton className="h-8 w-16" /> : (stats?.activeCount ?? 0)}
                    </p>
                  </ErListingCard>

                  <ErListingCard
                    eyebrow="TRUST & ID"
                    title="Pending verifications"
                    drawing="shield"
                    accent="amber"
                    padding="md"
                  >
                    <p className="font-mono text-2xl sm:text-[28px] font-bold text-er-text">
                      {loadingStats ? <ErSkeleton className="h-8 w-16" /> : (stats?.pendingApplications ?? pendingApps.length)}
                    </p>
                  </ErListingCard>

                  <ErListingCard
                    eyebrow="SUPPORT"
                    title="Open reports"
                    drawing="clock"
                    accent="coral"
                    padding="md"
                  >
                    <p className="font-mono text-2xl sm:text-[28px] font-bold text-er-text">
                      {loadingDisputes ? <ErSkeleton className="h-8 w-16" /> : openDisputes.length}
                    </p>
                  </ErListingCard>
                </div>

                {/* Runner verification queue */}
                <ErCard padding="lg" className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="text-lg font-bold text-er-text">Runner verification queue</h2>
                    {pendingApps.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveSection('verifications')}
                        className="text-sm font-semibold text-er-green-text hover:underline"
                      >
                        View all
                      </button>
                    )}
                  </div>

                  {loadingApps ? (
                    <ErSkeletonListRows rows={3} showBadge={false} />
                  ) : pendingApps.length === 0 ? (
                    <p className="text-sm text-er-muted py-4">
                      No pending runner verifications right now.
                    </p>
                  ) : (
                    <div>
                      {pendingApps.slice(0, 5).map((app) => (
                        <div
                          key={app.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4 first:pt-1 last:pb-1 border-b border-er-divider last:border-b-0"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-[15px] font-bold text-er-text">
                              {app.profiles?.full_name || 'Student Applicant'}
                            </p>
                            <p className="text-xs text-er-muted">
                              {app.reg_number} · ID and selfie received
                              {(app.idSignedUrl || app.document_proof_url) && (
                                <>
                                  {' · '}
                                  <button
                                    type="button"
                                    onClick={() => setInspectApp(app)}
                                    className="font-semibold text-er-green-text hover:underline"
                                  >
                                    Inspect ID &amp; Selfie
                                  </button>
                                </>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <ErButton
                              variant="primary"
                              size="sm"
                              isLoading={processingId === app.id}
                              onClick={() => handleReview(app, 'approve')}
                            >
                              Approve
                            </ErButton>
                            <ErButton
                              variant="danger-outline"
                              size="sm"
                              isLoading={processingId === app.id}
                              onClick={() => openRejectPrompt(app)}
                            >
                              Reject
                            </ErButton>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </ErCard>

                {/* Recent errands */}
                <ErCard padding="lg" className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="text-lg font-bold text-er-text">Recent errands</h2>
                    <button
                      type="button"
                      onClick={() => setActiveSection('errands')}
                      className="text-sm font-semibold text-er-green-text hover:underline"
                    >
                      View all
                    </button>
                  </div>

                  {loadingErrands ? (
                    <ErSkeletonListRows rows={3} showAction={false} />
                  ) : errands.length === 0 ? (
                    <p className="text-sm text-er-muted py-4">No errands recorded yet.</p>
                  ) : (
                    <div>
                      {errands.slice(0, 5).map((e) => {
                        const totalHeld = Number(e.total_fee || 0) + Number(e.item_budget || 0);
                        const subtitleParts = [
                          formatErrandCode(e.id),
                          e.requester?.full_name || `${e.pickup_location} to ${e.delivery_location}`,
                          e.runner?.full_name ? `Runner: ${e.runner.full_name}` : null,
                        ].filter(Boolean);
                        return (
                          <div
                            key={e.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4 first:pt-1 last:pb-1 border-b border-er-divider last:border-b-0"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="text-[15px] font-bold text-er-text truncate">{e.title}</p>
                              <p className="text-xs text-er-muted truncate">
                                {subtitleParts.join(' · ')}
                              </p>
                            </div>

                            <div className="flex items-center gap-4 shrink-0">
                              <ErBadge status={mapErrandStatusToBadge(e.status)} />
                              <span className="font-mono text-[15px] font-bold text-er-text min-w-[72px] text-right">
                                {formatCurrency(totalHeld)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </ErCard>

                {/* Reported issues */}
                <ErCard padding="lg" className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="text-lg font-bold text-er-text">Reported issues</h2>
                    {disputes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveSection('reports')}
                        className="text-sm font-semibold text-er-green-text hover:underline"
                      >
                        View all
                      </button>
                    )}
                  </div>

                  {loadingDisputes ? (
                    <ErSkeletonListRows rows={2} />
                  ) : openDisputes.length === 0 ? (
                    <p className="text-sm text-er-muted py-4">
                      No open reports. All campus escrows are operating normally.
                    </p>
                  ) : (
                    <div>
                      {openDisputes.slice(0, 5).map((d) => (
                        <div
                          key={d.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4 first:pt-1 last:pb-1 border-b border-er-divider last:border-b-0"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-[15px] font-bold text-er-text">{d.reason}</p>
                            <p className="text-xs text-er-muted">
                              {formatErrandCode(d.errand_id)} · raised by {d.initiator?.full_name || 'requester'}
                            </p>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <ErBadge status="pending" label="Open" />
                            <ErButton
                              variant="secondary"
                              size="sm"
                              onClick={() => setResolveTarget(d)}
                            >
                              Mark resolved
                            </ErButton>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </ErCard>
              </>
            )}

            {/* ── VERIFICATIONS VIEW ── */}
            {activeSection === 'verifications' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
                    Verifications
                  </h1>
                  <ErFilterTabs
                    ariaLabel="Filter runner applications"
                    value={appStatusFilter}
                    onChange={(v) => setAppStatusFilter(v)}
                    options={[
                      { value: 'pending', label: 'Pending' },
                      { value: 'approved', label: 'Approved' },
                      { value: 'denied', label: 'Rejected' },
                      { value: 'all', label: 'All' },
                    ]}
                  />
                </div>

                <ErCard padding="lg">
                  {loadingApps ? (
                    <ErSkeletonListRows rows={4} />
                  ) : applications.length === 0 ? (
                    <p className="text-sm text-er-muted py-6">
                      No runner applications in this category.
                    </p>
                  ) : (
                    <div>
                      {applications.map((app) => (
                        <div
                          key={app.id}
                          className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-4 first:pt-1 last:pb-1 border-b border-er-divider last:border-b-0"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-[15px] font-bold text-er-text">
                                {app.profiles?.full_name || 'Student Applicant'}
                              </p>
                              <ErBadge
                                status={
                                  app.status === 'approved'
                                    ? 'in_progress'
                                    : app.status === 'pending'
                                    ? 'pending'
                                    : 'cancelled'
                                }
                                label={
                                  app.status === 'approved'
                                    ? 'Approved'
                                    : app.status === 'pending'
                                    ? 'Pending'
                                    : 'Rejected'
                                }
                              />
                            </div>
                            <p className="text-xs text-er-muted">
                              {app.reg_number} · {app.profiles?.phone_number || 'No phone'} · Transport:{' '}
                              {app.transport_method || 'On foot'}
                            </p>
                            {(app.idSignedUrl || app.document_proof_url || app.selfieSignedUrl) && (
                              <button
                                type="button"
                                onClick={() => setInspectApp(app)}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-er-green-text hover:underline pt-1"
                              >
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                Inspect ID &amp; Selfie
                              </button>
                            )}
                          </div>

                          {app.status === 'pending' && (
                            <div className="flex items-center gap-2.5 shrink-0">
                              <ErButton
                                variant="primary"
                                size="sm"
                                isLoading={processingId === app.id}
                                onClick={() => handleReview(app, 'approve')}
                              >
                                Approve
                              </ErButton>
                              <ErButton
                                variant="danger-outline"
                                size="sm"
                                isLoading={processingId === app.id}
                                onClick={() => openRejectPrompt(app)}
                              >
                                Reject
                              </ErButton>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </ErCard>
              </div>
            )}

            {/* ── ERRANDS VIEW ── */}
            {activeSection === 'errands' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
                    Errands
                  </h1>
                  <ErFilterTabs
                    ariaLabel="Filter platform errands"
                    value={errandStatusFilter}
                    onChange={(v) => setErrandStatusFilter(v)}
                    options={[
                      { value: 'all', label: 'All' },
                      { value: 'unassigned', label: 'Unassigned' },
                      { value: 'in_progress', label: 'In progress' },
                      { value: 'completed', label: 'Completed' },
                      { value: 'cancelled', label: 'Cancelled' },
                    ]}
                  />
                </div>

                <ErCard padding="lg">
                  {loadingErrands ? (
                    <ErSkeletonListRows rows={4} />
                  ) : errands.length === 0 ? (
                    <p className="text-sm text-er-muted py-6">No errands found for this filter.</p>
                  ) : (
                    <div>
                      {errands.map((e) => {
                        const totalHeld = Number(e.total_fee || 0) + Number(e.item_budget || 0);
                        return (
                          <div
                            key={e.id}
                            className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-4 first:pt-1 last:pb-1 border-b border-er-divider last:border-b-0"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <p className="text-[15px] font-bold text-er-text">{e.title}</p>
                              <p className="text-xs text-er-muted">
                                {formatErrandCode(e.id)} · {e.pickup_location} to {e.delivery_location}
                                {e.runner?.full_name ? ` · Runner: ${e.runner.full_name}` : ''}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 shrink-0">
                              <ErBadge status={mapErrandStatusToBadge(e.status)} />
                              <span className="font-mono text-[15px] font-bold text-er-text min-w-[72px] text-right">
                                {formatCurrency(totalHeld)}
                              </span>
                              {e.status !== 'completed' && e.status !== 'cancelled' && (
                                <ErButton
                                  variant="danger-outline"
                                  size="sm"
                                  onClick={() => handleErrandAction(e.id, 'cancel')}
                                >
                                  Force Cancel
                                </ErButton>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </ErCard>
              </div>
            )}

            {/* ── REPORTS VIEW ── */}
            {activeSection === 'reports' && (
              <div className="space-y-6">
                <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
                  Reports
                </h1>

                <ErCard padding="lg">
                  {loadingDisputes ? (
                    <ErSkeletonListRows rows={3} />
                  ) : disputes.length === 0 ? (
                    <p className="text-sm text-er-muted py-6">No reports filed yet.</p>
                  ) : (
                    <div>
                      {disputes.map((d) => {
                        const isOpen = d.status === 'open' || d.status === 'under_review';
                        return (
                          <div
                            key={d.id}
                            className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-4 first:pt-1 last:pb-1 border-b border-er-divider last:border-b-0"
                          >
                            <div className="space-y-1 min-w-0">
                              <p className="text-[15px] font-bold text-er-text">{d.reason}</p>
                              <p className="text-xs text-er-muted">
                                {formatErrandCode(d.errand_id)} · raised by {d.initiator?.full_name || 'requester'}
                                {d.errand?.total_fee ? ` · Escrow: ${formatCurrency(d.errand.total_fee)}` : ''}
                              </p>
                              {d.description && (
                                <p className="text-sm text-er-muted pt-1">{d.description}</p>
                              )}
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                              <ErBadge
                                status={isOpen ? 'pending' : 'completed'}
                                label={isOpen ? 'Open' : 'Resolved'}
                              />
                              {isOpen && (
                                <ErButton
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setResolveTarget(d)}
                                >
                                  Mark resolved
                                </ErButton>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </ErCard>
              </div>
            )}

            {/* ── TREASURY PAYOUTS VIEW ── */}
            {activeSection === 'payouts' && (
              <div className="space-y-6">
                <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
                  Treasury Payouts
                </h1>

                <ErCard padding="lg">
                  {loadingPayouts ? (
                    <ErSkeletonListRows rows={3} showBadge={false} />
                  ) : payouts.length === 0 ? (
                    <p className="text-sm text-er-muted py-6">No pending runner payout requests.</p>
                  ) : (
                    <div>
                      {payouts.map((p) => (
                        <div
                          key={p.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4 first:pt-1 last:pb-1 border-b border-er-divider last:border-b-0"
                        >
                          <div className="space-y-0.5">
                            <p className="text-[15px] font-bold text-er-text">
                              {p.profiles?.full_name || 'Runner'}
                            </p>
                            <p className="text-xs text-er-muted">
                              {p.profiles?.bank_name || 'Bank N/A'} · Acc: {p.profiles?.account_number || 'N/A'}
                            </p>
                          </div>

                          <div className="flex items-center gap-4 shrink-0">
                            <span className="font-mono text-lg font-bold text-er-green-text">
                              {formatCurrency(p.amount)}
                            </span>
                            <ErButton
                              variant="primary"
                              size="sm"
                              isLoading={processingPayoutId === p.id}
                              onClick={() => handleProcessPayout(p.id)}
                            >
                              Process Transfer
                            </ErButton>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </ErCard>
              </div>
            )}

            {/* ── FINANCIAL LEDGER HUB ── */}
            {activeSection === 'ledger' && (
              <div className="space-y-6">
                <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
                  Financial Ledger
                </h1>
                <FinancialLedgerHub />
              </div>
            )}

            {/* ── USERS DIRECTORY ── */}
            {activeSection === 'users' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
                    Users Directory
                  </h1>
                  <ErFilterTabs
                    ariaLabel="Filter users by role"
                    value={userRoleFilter}
                    onChange={(v) => setUserRoleFilter(v)}
                    options={[
                      { value: 'all', label: 'All' },
                      { value: 'student', label: 'Students' },
                      { value: 'runner', label: 'Runners' },
                      { value: 'suspended', label: 'Suspended' },
                    ]}
                  />
                </div>

                <div className="max-w-md">
                  <label htmlFor="admin-user-search" className="sr-only">
                    Search name, email, or matric
                  </label>
                  <ErInput
                    id="admin-user-search"
                    value={userSearchQuery}
                    onChange={(e) => setUserSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && fetchUsers()}
                    placeholder="Search name, email, or matric…"
                  />
                </div>

                <ErCard padding="lg">
                  {loadingUsers ? (
                    <ErSkeletonListRows rows={4} />
                  ) : users.length === 0 ? (
                    <p className="text-sm text-er-muted py-6">No users found.</p>
                  ) : (
                    <div>
                      {users.map((u) => {
                        const isSuspended = u.account_status === 'suspended' || u.role === 'suspended';
                        return (
                          <div
                            key={u.id}
                            className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-4 first:pt-1 last:pb-1 border-b border-er-divider last:border-b-0"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-[15px] font-bold text-er-text">{u.full_name}</p>
                                <ErBadge
                                  status={isSuspended ? 'cancelled' : u.role === 'runner' ? 'in_progress' : 'neutral'}
                                  label={isSuspended ? 'Suspended' : u.role}
                                />
                              </div>
                              <p className="text-xs text-er-muted">
                                {u.student_id || 'No matric'} · {u.email}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 shrink-0">
                              {u.wallets?.[0] && (
                                <span className="font-mono text-sm font-bold text-er-text">
                                  {formatCurrency(u.wallets[0].balance)}
                                </span>
                              )}
                              {!isSuspended && u.role !== 'admin' ? (
                                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                                  <ErInput
                                    aria-label={`Suspension reason for ${u.full_name}`}
                                    placeholder="Reason…"
                                    value={userActionNotes[u.id] || ''}
                                    onChange={(e) =>
                                      setUserActionNotes((prev) => ({ ...prev, [u.id]: e.target.value }))
                                    }
                                    className="w-full sm:w-36 !min-h-[44px] sm:!min-h-[40px] text-xs"
                                  />
                                  <ErButton
                                    variant="danger-outline"
                                    size="sm"
                                    isLoading={processingId === u.id}
                                    onClick={() => handleUserAction(u.id, 'suspend_user')}
                                  >
                                    Suspend
                                  </ErButton>
                                </div>
                              ) : isSuspended ? (
                                <ErButton
                                  variant="primary"
                                  size="sm"
                                  isLoading={processingId === u.id}
                                  onClick={() => handleUserAction(u.id, 'reactivate_user')}
                                >
                                  Reactivate
                                </ErButton>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </ErCard>
              </div>
            )}
          </main>
        </div>

        {/* Resolve Report Modal */}
        <ErModal
          open={Boolean(resolveTarget)}
          title="Resolve reported issue"
          subtitle={
            resolveTarget
              ? `${resolveTarget.reason} · ${formatErrandCode(resolveTarget.errand_id)}`
              : undefined
          }
          onClose={() => setResolveTarget(null)}
        >
          {resolveTarget && (
            <div className="space-y-4">
              {resolveTarget.description && (
                <p className="text-sm text-er-muted leading-relaxed">{resolveTarget.description}</p>
              )}
              <div>
                <label htmlFor="resolve-admin-notes" className="block text-xs font-semibold text-er-text mb-1.5">
                  Admin notes (optional)
                </label>
                <ErInput
                  id="resolve-admin-notes"
                  value={disputeNotes[resolveTarget.id] || ''}
                  onChange={(e) =>
                    setDisputeNotes((prev) => ({ ...prev, [resolveTarget.id]: e.target.value }))
                  }
                  placeholder="Add resolution note…"
                />
              </div>
              <div className="flex flex-col gap-2.5 pt-2">
                <ErButton
                  variant="primary"
                  fullWidth
                  isLoading={resolvingDispute}
                  onClick={() => handleResolveDispute(resolveTarget, 'payout_runner')}
                >
                  Release Payout to Runner
                </ErButton>
                <ErButton
                  variant="secondary"
                  fullWidth
                  isLoading={resolvingDispute}
                  onClick={() => handleResolveDispute(resolveTarget, 'refund')}
                >
                  Refund Requester (100%)
                </ErButton>
                <ErButton
                  variant="ghost"
                  fullWidth
                  isLoading={resolvingDispute}
                  onClick={() => handleResolveDispute(resolveTarget, 'no_action')}
                >
                  Mark Resolved (No Escrow Change)
                </ErButton>
              </div>
            </div>
          )}
        </ErModal>

        {/* Student ID & Selfie Side-by-Side Inspection Modal */}
        <ErModal
          open={Boolean(inspectApp)}
          title="Verification Proof Inspection"
          subtitle={
            inspectApp
              ? `${inspectApp.profiles?.full_name || 'Applicant'} · ${inspectApp.reg_number}`
              : undefined
          }
          onClose={() => setInspectApp(null)}
        >
          {inspectApp && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-er-muted">
                    Student ID Card
                  </p>
                  {inspectApp.idSignedUrl || inspectApp.document_proof_url?.startsWith('http') ? (
                    <img
                      src={inspectApp.idSignedUrl || inspectApp.document_proof_url}
                      alt="Student ID verification card"
                      className="w-full max-h-56 rounded-er-control object-contain border border-er-border bg-[var(--surface-secondary)] er-media-surface"
                    />
                  ) : (
                    <div className="h-40 rounded-er-control border border-er-border flex items-center justify-center text-xs text-er-muted">
                      ID image unavailable
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-er-muted">
                    Selfie Holding ID
                  </p>
                  {inspectApp.selfieSignedUrl || inspectApp.face_verification_url?.startsWith('http') ? (
                    <img
                      src={inspectApp.selfieSignedUrl || inspectApp.face_verification_url || ''}
                      alt="Applicant selfie holding ID"
                      className="w-full max-h-56 rounded-er-control object-contain border border-er-border bg-[var(--surface-secondary)] er-media-surface"
                    />
                  ) : (
                    <div className="h-40 rounded-er-control border border-er-border flex items-center justify-center text-xs text-er-muted">
                      Selfie image not provided
                    </div>
                  )}
                </div>
              </div>

              {inspectApp.status === 'pending' && (
                <div className="flex flex-wrap gap-2.5 pt-2 border-t border-er-divider">
                  <ErButton
                    variant="primary"
                    className="flex-1"
                    isLoading={processingId === inspectApp.id}
                    onClick={() => handleReview(inspectApp, 'approve')}
                  >
                    Approve &amp; Activate Runner
                  </ErButton>
                  <ErButton
                    variant="danger-outline"
                    className="flex-1"
                    isLoading={processingId === inspectApp.id}
                    onClick={() => openRejectPrompt(inspectApp)}
                  >
                    Reject with Reason
                  </ErButton>
                </div>
              )}
            </div>
          )}
        </ErModal>

        {/* Rejection Reason Modal */}
        <ErModal
          open={Boolean(rejectTarget)}
          title="Reject verification"
          subtitle={
            rejectTarget
              ? `${rejectTarget.profiles?.full_name || 'Applicant'} · ${rejectTarget.reg_number}`
              : undefined
          }
          onClose={() => setRejectTarget(null)}
        >
          {rejectTarget && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (rejectReason.trim().length < 5) {
                  toast.error('Enter at least 5 characters explaining why it was rejected.');
                  return;
                }
                handleReview(rejectTarget, 'reject', rejectReason.trim());
              }}
              className="space-y-4"
            >
              <ErFormField
                id="reject-reason-input"
                label="Reason shown to student"
                hint="They will see this note when re-uploading on Verify Student ID."
                required
              >
                <ErTextarea
                  id="reject-reason-input"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Matric number on ID card does not match, or selfie face is unclear."
                  rows={3}
                  required
                />
              </ErFormField>
              <div className="flex gap-2.5">
                <ErButton type="button" variant="secondary" fullWidth onClick={() => setRejectTarget(null)}>
                  Cancel
                </ErButton>
                <ErButton
                  type="submit"
                  variant="danger"
                  fullWidth
                  isLoading={processingId === rejectTarget.id}
                >
                  Confirm Reject
                </ErButton>
              </div>
            </form>
          )}
        </ErModal>
      </div>
  );
}
