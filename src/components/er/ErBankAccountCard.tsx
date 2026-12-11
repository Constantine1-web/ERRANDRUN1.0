'use client';

import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { authFetch } from '@/lib/apiClient';
import {
  ErBadge,
  ErBanner,
  ErButton,
  ErCard,
  ErFormField,
  ErInput,
  ErSelect,
  ErSkeleton,
} from '@/components/er';

export interface LinkedBankAccount {
  bankName: string;
  bankCode: string | null;
  accountNumber: string;
  accountName: string;
  recipientCode?: string | null;
  verifiedAt?: string | null;
}

interface BankOption {
  name: string;
  code: string;
}

interface ErBankAccountCardProps {
  onLinkedChange?: (account: LinkedBankAccount | null) => void;
}

export function ErBankAccountCard({ onLinkedChange }: ErBankAccountCardProps) {
  const [loading, setLoading] = useState(true);
  const [linkedAccount, setLinkedAccount] = useState<LinkedBankAccount | null>(null);
  const [editing, setEditing] = useState(false);

  const [banks, setBanks] = useState<BankOption[]>([]);
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [resolvedName, setResolvedName] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [acctRes, banksRes] = await Promise.all([
          authFetch('/api/wallet/bank-account').then((r) => r.json()).catch(() => null),
          authFetch('/api/wallet/banks').then((r) => r.json()).catch(() => null),
        ]);
        if (!active) return;

        if (banksRes?.success && Array.isArray(banksRes.banks)) {
          setBanks(banksRes.banks);
        }
        if (acctRes?.success && acctRes.linked && acctRes.bankAccount) {
          setLinkedAccount(acctRes.bankAccount);
          onLinkedChange?.(acctRes.bankAccount);
        } else {
          setLinkedAccount(null);
          onLinkedChange?.(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const selectedBank = banks.find((b) => b.code === bankCode);

  const handleResolve = async () => {
    setErrorMsg(null);
    setResolvedName(null);
    const cleanNum = accountNumber.replace(/\D/g, '');
    if (!bankCode) {
      setErrorMsg('Select your bank first.');
      return;
    }
    if (cleanNum.length !== 10) {
      setErrorMsg('Enter a valid 10-digit Nigerian account number.');
      return;
    }

    setResolving(true);
    try {
      const res = await authFetch('/api/wallet/bank-account', {
        method: 'POST',
        body: JSON.stringify({
          action: 'resolve',
          bankCode,
          bankName: selectedBank?.name || bankCode,
          accountNumber: cleanNum,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data?.error || 'Could not verify account details');
      }
      setResolvedName(data.accountName);
      toast.success(`Verified: ${data.accountName}`);
    } catch (err: any) {
      const msg = err?.message || 'Bank verification failed';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setResolving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanNum = accountNumber.replace(/\D/g, '');
    if (!bankCode || cleanNum.length !== 10) {
      setErrorMsg('Select your bank and enter a valid 10-digit account number.');
      return;
    }

    setSaving(true);
    try {
      const res = await authFetch('/api/wallet/bank-account', {
        method: 'POST',
        body: JSON.stringify({
          action: 'save',
          bankCode,
          bankName: selectedBank?.name || bankCode,
          accountNumber: cleanNum,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data?.error || 'Could not save bank account');
      }
      setLinkedAccount(data.bankAccount);
      onLinkedChange?.(data.bankAccount);
      setEditing(false);
      setResolvedName(null);
      setAccountNumber('');
      setBankCode('');
      toast.success('Bank account verified and linked!');
    } catch (err: any) {
      const msg = err?.message || 'Could not link bank account';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ErCard padding="lg" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-er-control bg-er-green-soft text-er-green-text flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-er-text">Payout Bank Account</h2>
            <p className="text-xs text-er-muted">
              Link and verify your Nigerian bank account via Paystack for withdrawals.
            </p>
          </div>
        </div>

        {linkedAccount && !editing && <ErBadge status="in_progress" label="Verified" />}
      </div>

      {loading ? (
        <div role="status" aria-label="Loading bank account" className="space-y-3">
          <ErSkeleton className="h-5 w-48" />
          <ErSkeleton className="h-4 w-64 max-w-full" />
        </div>
      ) : linkedAccount && !editing ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-er-divider">
          <div className="space-y-1 min-w-0">
            <p className="text-[15px] font-bold text-er-text break-words flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-er-green-text shrink-0" aria-hidden="true" />
              {linkedAccount.accountName}
            </p>
            <p className="text-sm text-er-muted break-words">
              {linkedAccount.bankName} ·{' '}
              <span className="font-mono font-semibold text-er-text">{linkedAccount.accountNumber}</span>
            </p>
          </div>
          <ErButton
            variant="secondary"
            size="sm"
            onClick={() => {
              setEditing(true);
              setErrorMsg(null);
              setResolvedName(null);
              setAccountNumber(linkedAccount.accountNumber || '');
              setBankCode(linkedAccount.bankCode || '');
            }}
            className="shrink-0"
          >
            Change bank
          </ErButton>
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-4 pt-2 border-t border-er-divider">
          {errorMsg && <ErBanner variant="danger">{errorMsg}</ErBanner>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ErFormField id="bank-select" label="Bank Name" required>
              <ErSelect
                id="bank-select"
                value={bankCode}
                onChange={(e) => {
                  setBankCode(e.target.value);
                  setResolvedName(null);
                  setErrorMsg(null);
                }}
                required
              >
                <option value="">Select your bank…</option>
                {banks.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.name}
                  </option>
                ))}
              </ErSelect>
            </ErFormField>

            <ErFormField id="bank-account-number" label="10-Digit Account Number" required>
              <ErInput
                id="bank-account-number"
                type="text"
                inputMode="numeric"
                maxLength={10}
                mono
                placeholder="0123456789"
                value={accountNumber}
                onChange={(e) => {
                  setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10));
                  setResolvedName(null);
                  setErrorMsg(null);
                }}
                required
              />
            </ErFormField>
          </div>

          {resolvedName && (
            <ErBanner variant="info">
              <span className="inline-flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                Account Name Verified: <strong>{resolvedName}</strong>
              </span>
            </ErBanner>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <ErButton
              type="button"
              variant="secondary"
              isLoading={resolving}
              loadingLabel="Verifying…"
              disabled={!bankCode || accountNumber.length !== 10 || saving}
              onClick={handleResolve}
            >
              Verify Account
            </ErButton>

            <ErButton
              type="submit"
              variant="primary"
              isLoading={saving}
              loadingLabel="Linking…"
              disabled={!bankCode || accountNumber.length !== 10 || resolving}
            >
              {resolvedName ? 'Save & Link Bank Account' : 'Verify & Link Account'}
            </ErButton>

            {linkedAccount && (
              <ErButton
                type="button"
                variant="ghost"
                onClick={() => {
                  setEditing(false);
                  setErrorMsg(null);
                  setResolvedName(null);
                }}
              >
                Cancel
              </ErButton>
            )}
          </div>
        </form>
      )}
    </ErCard>
  );
}
