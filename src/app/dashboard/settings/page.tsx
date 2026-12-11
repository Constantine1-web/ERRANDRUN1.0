'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { useAppStore } from '@/lib/store';
import toast from 'react-hot-toast';
import { ErBankAccountCard, ErButton, ErCard, ErFormField, ErInput } from '@/components/er';
import { ThemeToggle } from '@/components/ThemeToggle';

export default function SettingsPage() {
  const router = useRouter();
  const { user, setUser, logout } = useAppStore();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phoneNumber || '');
  const [saving, setSaving] = useState(false);

  const [emailAlerts, setEmailAlerts] = useState(true);
  const [errandUpdates, setErrandUpdates] = useState(true);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ full_name: fullName.trim(), phone_number: phone.trim(), updated_at: new Date().toISOString() })
        .eq('id', user.id);
      if (error) throw error;
      setUser({ ...user, fullName: fullName.trim(), phoneNumber: phone.trim() });
      toast.success('Settings saved');
    } catch (err: any) {
      toast.error(err?.message || 'Could not save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    logout();
    router.push('/');
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
          Settings
        </h1>
        <p className="text-sm text-er-muted">Manage your student account, notifications, and security.</p>
      </div>

      {/* Account Details */}
      <ErCard padding="lg">
        <form onSubmit={handleSave} className="space-y-5">
          <h2 className="text-lg font-bold text-er-text">Account</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ErFormField id="settings-name" label="Full Legal Name" required>
              <ErInput id="settings-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </ErFormField>
            <ErFormField id="settings-phone" label="Phone Number">
              <ErInput id="settings-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </ErFormField>
          </div>
          <ErFormField id="settings-matric" label="Matric / Reg Number" hint="Contact campus support to update verified matric records.">
            <ErInput id="settings-matric" value={user?.studentId || 'Not set'} disabled />
          </ErFormField>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <ErButton type="submit" variant="primary" isLoading={saving}>
              Save changes
            </ErButton>
            <Link href="/dashboard/verify">
              <ErButton variant="secondary">Student ID verification</ErButton>
            </Link>
          </div>
        </form>
      </ErCard>

      {/* Payout Bank Account */}
      <ErBankAccountCard />

      {/* Appearance */}
      <ErCard padding="lg" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-er-text">Appearance</h2>
          <p className="text-xs text-er-muted">Choose Light, Dark, or follow your System setting.</p>
        </div>
        <ThemeToggle variant="appearance" />
      </ErCard>

      {/* Notification Preferences */}
      <ErCard padding="lg" className="space-y-4">
        <h2 className="text-lg font-bold text-er-text">Notifications</h2>
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-er-divider">
          <div>
            <p className="text-[15px] font-bold text-er-text">Errand status updates</p>
            <p className="text-xs text-er-muted">Alerts when a Runner accepts, purchases items, or arrives.</p>
          </div>
          <ErButton variant="toggle" active={errandUpdates} onClick={() => setErrandUpdates((v) => !v)}>
            {errandUpdates ? 'On' : 'Off'}
          </ErButton>
        </div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[15px] font-bold text-er-text">Wallet &amp; escrow receipts</p>
            <p className="text-xs text-er-muted">Email confirmations for Paystack deposits and item budget refunds.</p>
          </div>
          <ErButton variant="toggle" active={emailAlerts} onClick={() => setEmailAlerts((v) => !v)}>
            {emailAlerts ? 'On' : 'Off'}
          </ErButton>
        </div>
      </ErCard>

      {/* Session */}
      <ErCard padding="lg" className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-er-text">Sign out</h2>
          <p className="text-xs text-er-muted">Sign out of Errand Run on this device.</p>
        </div>
        <ErButton variant="danger-outline" onClick={handleSignOut}>
          Sign out
        </ErButton>
      </ErCard>
    </div>
  );
}
