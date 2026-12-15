'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { authFetch } from '@/lib/apiClient';
import { useAppStore } from '@/lib/store';
import { formatCurrency } from '@/utils/pricing';
import toast from 'react-hot-toast';
import {
  ErBankAccountCard,
  ErBanner,
  ErButton,
  ErCard,
  ErFormField,
  ErInput,
  ErListingCard,
  ErModal,
  ErSkeletonKpiGrid,
  ErSkeletonListRows,
  type LinkedBankAccount,
} from '@/components/er';

interface FinancialOp {
  id: string;
  operation_type: string;
  amount_kobo: number;
  status: string;
  errand_id?: string | null;
  provider_reference?: string | null;
  created_at: string;
}

interface ActivePass {
  id: string;
  plan_code: 'monthly' | 'semester';
  expires_at: string;
}

function formatShortRef(op: FinancialOp): string {
  if (op.operation_type === 'FUNDING') return 'Paystack';
  if (op.errand_id) return `#ER-${op.errand_id.slice(0, 4).toUpperCase()}`;
  return `#ER-${op.id.slice(0, 4).toUpperCase()}`;
}

function formatDay(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function getLedgerLabel(type: string): { title: string; positive: boolean } {
  switch (type) {
    case 'FUNDING':
      return { title: 'Wallet top-up', positive: true };
    case 'RESERVATION':
      return { title: 'Errand funds reserved', positive: false };
    case 'REFUND':
      return { title: 'Change refunded', positive: true };
    case 'SETTLEMENT':
      return { title: 'Errand settled', positive: false };
    case 'WITHDRAWAL':
      return { title: 'Bank payout requested', positive: false };
    default:
      return { title: type, positive: false };
  }
}

function WalletContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAppStore();

  const [balance, setBalance] = useState(0);
  const [totalEarned, setTotalEarned] = useState(0);
  const [totalSpent, setTotalSpent] = useState(0);
  const [operations, setOperations] = useState<FinancialOp[]>([]);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [reconciling, setReconciling] = useState(false);

  // CampusPass state
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'semester'>('monthly');
  const [activePass, setActivePass] = useState<ActivePass | null>(null);
  const [subscribing, setSubscribing] = useState(false);

  // Modals
  const [isAddFundsOpen, setIsAddFundsOpen] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState('5000');
  const [topUpLoading, setTopUpLoading] = useState(false);

  const [isWithdrawOpen, setIsWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [linkedBank, setLinkedBank] = useState<LinkedBankAccount | null>(null);

  const loadWallet = async () => {
    setLoading(true);
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) return;

      const [summaryRes, passRes] = await Promise.all([
        authFetch('/api/wallet/summary').then((r) => r.json()).catch(() => null),
        authFetch('/api/subscriptions/campus-pass').then((r) => r.json()).catch(() => null),
      ]);

      if (summaryRes?.success && summaryRes.wallet) {
        setBalance(Number(summaryRes.wallet.balance || 0));
        setTotalEarned(Number(summaryRes.wallet.total_earned || 0));
        setTotalSpent(Number(summaryRes.wallet.total_spent || 0));
        if (Array.isArray(summaryRes.operations)) {
          setOperations(summaryRes.operations);
        }
      }
      if (passRes?.success && passRes.activePass) {
        setActivePass(passRes.activePass);
      }
    } catch (err) {
      console.warn('Wallet load warning:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWallet();
  }, []);

  // Verify Paystack return reference
  useEffect(() => {
    const ref = searchParams.get('reference') || searchParams.get('trxref');
    if (!ref) return;
    setVerifying(true);
    authFetch(`/api/payments?reference=${encodeURIComponent(ref)}`)
      .then((res) => res.json())
      .then((data) => {
        if (data?.success) {
          toast.success(
            data.alreadyProcessed
              ? 'Payment already credited to your wallet'
              : 'Wallet funded successfully!',
          );
          if (typeof data.balance === 'number') {
            setBalance(data.balance);
          }
          window.dispatchEvent(new Event('er-wallet-updated'));
          loadWallet();
          router.replace('/dashboard/wallet');
        } else {
          toast.error(data?.error || 'Could not verify Paystack payment');
        }
      })
      .catch(() => {
        toast.error('Network error verifying Paystack payment');
      })
      .finally(() => setVerifying(false));
  }, [searchParams, router]);

  const handleSyncPaystack = async () => {
    setReconciling(true);
    try {
      const res = await authFetch('/api/payments/reconcile', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data?.error || 'Could not sync Paystack payments');
      }
      if (data.creditedCount > 0) {
        toast.success(`Credited ${formatCurrency(data.creditedNaira)} from Paystack!`);
        if (typeof data.balance === 'number') setBalance(data.balance);
        window.dispatchEvent(new Event('er-wallet-updated'));
        await loadWallet();
      } else {
        toast.success('Wallet is already up to date with Paystack.');
        window.dispatchEvent(new Event('er-wallet-updated'));
        await loadWallet();
      }
    } catch (err: any) {
      toast.error(err?.message || 'Sync failed');
    } finally {
      setReconciling(false);
    }
  };

  const handleTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(topUpAmount);
    if (!numeric || numeric < 100) {
      toast.error('Minimum top-up is ₦100');
      return;
    }
    setTopUpLoading(true);
    try {
      const res = await authFetch('/api/payments', {
        method: 'POST',
        body: JSON.stringify({ amount: numeric }),
      });
      const result = await res.json();
      if (!res.ok || !result?.data?.authorization_url) {
        throw new Error(result?.error || 'Could not start Paystack payment');
      }
      window.location.href = result.data.authorization_url;
    } catch (err: any) {
      toast.error(err?.message || 'Payment initialization failed');
      setTopUpLoading(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(withdrawAmount);
    if (!numeric || numeric < 100) {
      toast.error('Minimum payout is ₦100');
      return;
    }
    if (numeric > balance) {
      toast.error('Amount exceeds your available balance');
      return;
    }
    setWithdrawLoading(true);
    try {
      const res = await authFetch('/api/wallet/withdraw', {
        method: 'POST',
        body: JSON.stringify({ amount: numeric }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result?.error || 'Withdrawal request failed');
      }
      toast.success(result?.message || 'Payout request submitted');
      setIsWithdrawOpen(false);
      setWithdrawAmount('');
      window.dispatchEvent(new Event('er-wallet-updated'));
      loadWallet();
    } catch (err: any) {
      toast.error(err?.message || 'Withdrawal failed');
    } finally {
      setWithdrawLoading(false);
    }
  };

  const handleSubscribePass = async () => {
    setSubscribing(true);
    try {
      const res = await authFetch('/api/subscriptions/campus-pass', {
        method: 'POST',
        body: JSON.stringify({ planCode: selectedPlan }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result?.error || 'Subscription failed');
      }
      toast.success('CampusPass activated');
      loadWallet();
    } catch (err: any) {
      toast.error(err?.message || 'Could not activate CampusPass');
    } finally {
      setSubscribing(false);
    }
  };

  // TEMPORARY: unlocked for all signed-in users until re-locked to runner/admin
  const canWithdraw = Boolean(user) || balance > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-er-muted">
            ESCROW &amp; TREASURY
          </p>
          <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
            Campus Money Hub
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ErButton
            variant="secondary"
            size="sm"
            isLoading={reconciling}
            loadingLabel="Syncing…"
            onClick={handleSyncPaystack}
          >
            Sync Payment
          </ErButton>
          <ErButton
            variant="secondary"
            onClick={() => setIsWithdrawOpen(true)}
            disabled={!canWithdraw}
            title={!canWithdraw ? 'Available for verified Runners' : undefined}
          >
            Request Payout
          </ErButton>
          <ErButton variant="primary" pulseOnce onClick={() => setIsAddFundsOpen(true)}>
            Top Up Balance
          </ErButton>
        </div>
      </div>

      {verifying && (
        <ErBanner variant="info">
          Verifying your Paystack transaction with campus treasury...
        </ErBanner>
      )}

      {/* 3-Column KPI Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ErCard variant="navy" padding="lg">
          <p className="text-xs font-medium text-[var(--featured-muted)]">Available Balance</p>
          <p className="font-mono text-3xl sm:text-[34px] font-bold text-[var(--featured-text)] mt-2">
            {formatCurrency(balance)}
          </p>
        </ErCard>

        <ErListingCard
          eyebrow="LIFETIME"
          title="Total Career Earnings"
          drawing="runner"
          accent="emerald"
          padding="lg"
        >
          <p className="font-mono text-3xl sm:text-[34px] font-bold text-er-text">
            {formatCurrency(totalEarned)}
          </p>
        </ErListingCard>

        <ErListingCard
          eyebrow="SPENDING"
          title="Total Dispatched / Spent"
          drawing="wallet"
          accent="navy"
          padding="lg"
        >
          <p className="font-mono text-3xl sm:text-[34px] font-bold text-er-text">
            {formatCurrency(totalSpent)}
          </p>
        </ErListingCard>
      </div>

      {/* Payout Bank Account Linking & Verification */}
      <ErBankAccountCard onLinkedChange={setLinkedBank} />

      {/* Bottom 2-Column Layout: Ledger + CampusPass */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Ledger */}
        <ErCard className="lg:col-span-7 space-y-4">
          <h2 className="text-lg font-bold text-er-text">Ledger</h2>

          {loading ? (
            <ErSkeletonListRows rows={4} showAction={false} showBadge={false} />
          ) : operations.length === 0 ? (
            <p className="text-sm text-er-muted py-6">No transactions recorded on your campus ledger yet.</p>
          ) : (
            <div>
              {operations.map((op) => {
                const meta = getLedgerLabel(op.operation_type);
                const amount = formatCurrency(Number(op.amount_kobo || 0) / 100);
                return (
                  <div
                    key={op.id}
                    className="flex items-center justify-between gap-4 py-4 first:pt-1 last:pb-1 border-b border-er-divider last:border-b-0"
                  >
                    <div className="min-w-0">
                      <p className="text-[15px] font-bold text-er-text break-words">{meta.title}</p>
                      <p className="text-xs text-er-muted mt-0.5 break-words">
                        {formatShortRef(op)} · {formatDay(op.created_at)}
                      </p>
                    </div>
                    <span
                      className={`font-mono font-bold text-[15px] shrink-0 ${
                        meta.positive ? 'text-er-green-text' : 'text-er-text'
                      }`}
                    >
                      {meta.positive ? `+${amount}` : `-${amount}`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </ErCard>

        {/* CampusPass Card */}
        <ErCard className="lg:col-span-5 space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-er-green-text">
              CAMPUSPASS
            </p>
            <h2 className="text-2xl font-bold text-er-text leading-snug">
              0% surge. 10% platform fee.
            </h2>
            <p className="text-sm text-er-muted">
              Waives weather and rush-hour surge on every errand.
            </p>
          </div>

          {activePass ? (
            <ErBanner variant="info">
              CampusPass ({activePass.plan_code}) is active until{' '}
              {new Date(activePass.expires_at).toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
              .
            </ErBanner>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="CampusPass plan">
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedPlan === 'monthly'}
                  onClick={() => setSelectedPlan('monthly')}
                  className={[
                    'min-h-[48px] px-4 rounded-er-control text-left font-bold text-[15px] border transition-colors',
                    selectedPlan === 'monthly'
                      ? 'border-[var(--text)] bg-er-surface text-er-text border-2 shadow-[var(--shadow-card)]'
                      : 'border-er-border-input bg-er-surface text-er-text hover:bg-er-surface-hover',
                  ].join(' ')}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedPlan === 'semester'}
                  onClick={() => setSelectedPlan('semester')}
                  className={[
                    'min-h-[48px] px-4 rounded-er-control text-left font-bold text-[15px] border transition-colors',
                    selectedPlan === 'semester'
                      ? 'border-[var(--text)] bg-er-surface text-er-text border-2 shadow-[var(--shadow-card)]'
                      : 'border-er-border-input bg-er-surface text-er-text hover:bg-er-surface-hover',
                  ].join(' ')}
                >
                  Semester
                </button>
              </div>

              <ErButton variant="primary" fullWidth isLoading={subscribing} onClick={handleSubscribePass}>
                Subscribe
              </ErButton>

              <p className="text-xs text-er-muted">
                Prices are set by the backend; none shown here.
              </p>
            </>
          )}
        </ErCard>
      </div>

      {/* Top Up Modal */}
      <ErModal
        open={isAddFundsOpen}
        title="Top Up Balance"
        subtitle="Fund your wallet securely via Paystack."
        onClose={() => setIsAddFundsOpen(false)}
      >
        <form onSubmit={handleTopUp} className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[1000, 2000, 5000, 10000].map((amt) => (
              <ErButton
                key={amt}
                variant={Number(topUpAmount) === amt ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setTopUpAmount(String(amt))}
                className="font-mono text-xs px-2"
              >
                {formatCurrency(amt)}
              </ErButton>
            ))}
          </div>
          <ErFormField id="wallet-topup-amount" label="Amount (₦)" required>
            <ErInput
              id="wallet-topup-amount"
              type="number"
              min={100}
              step={100}
              mono
              value={topUpAmount}
              onChange={(e) => setTopUpAmount(e.target.value)}
              required
            />
          </ErFormField>
          <ErButton type="submit" variant="primary" fullWidth isLoading={topUpLoading}>
            Proceed to Paystack ({formatCurrency(Number(topUpAmount || 0))})
          </ErButton>
        </form>
      </ErModal>

      {/* Withdraw Modal */}
      <ErModal
        open={isWithdrawOpen}
        title="Request Payout"
        subtitle={`Available balance: ${formatCurrency(balance)}`}
        onClose={() => setIsWithdrawOpen(false)}
      >
        {!linkedBank ? (
          <div className="space-y-4">
            <ErBanner variant="danger">
              You need to link and verify a Nigerian bank account before requesting a payout.
            </ErBanner>
            <ErButton variant="primary" fullWidth onClick={() => setIsWithdrawOpen(false)}>
              Link bank account on Wallet page
            </ErButton>
          </div>
        ) : (
          <form onSubmit={handleWithdraw} className="space-y-4">
            <ErBanner variant="info">
              Sending to <strong>{linkedBank.accountName}</strong> · {linkedBank.bankName} (
              <span className="font-mono">{linkedBank.accountNumber}</span>)
            </ErBanner>
            <ErFormField id="wallet-withdraw-amount" label="Amount (₦)" hint="Minimum payout is ₦100 (temporarily unlocked)." required>
              <ErInput
                id="wallet-withdraw-amount"
                type="number"
                min={100}
                max={balance}
                step={100}
                mono
                placeholder="100"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                required
              />
            </ErFormField>
            <ErButton type="submit" variant="primary" fullWidth isLoading={withdrawLoading} loadingLabel="Processing payout…">
              Confirm Bank Payout
            </ErButton>
          </form>
        )}
      </ErModal>
    </div>
  );
}

export default function WalletPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <ErSkeletonKpiGrid count={3} />
          <ErCard padding="lg">
            <ErSkeletonListRows rows={4} showAction={false} showBadge={false} />
          </ErCard>
        </div>
      }
    >
      <WalletContent />
    </Suspense>
  );
}
