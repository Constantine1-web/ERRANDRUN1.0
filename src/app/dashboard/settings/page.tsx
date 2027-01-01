'use client';

import React, { useEffect, useState } from 'react';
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

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  const [emailAlerts, setEmailAlerts] = useState(true);
  const [errandUpdates, setErrandUpdates] = useState(true);

  useEffect(() => {
    if (user?.fullName && !fullName) setFullName(user.fullName);
    if (user?.phoneNumber && !phone) setPhone(user.phoneNumber);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.fullName, user?.phoneNumber]);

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

  const passwordMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }
    setChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated successfully');
    } catch (err: any) {
      toast.error(err?.message || 'Could not update password');
    } finally {
      setChangingPassword(false);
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ErFormField id="settings-email" label="Account Email">
              <ErInput id="settings-email" value={user?.email || 'Not available'} disabled />
            </ErFormField>
            <ErFormField id="settings-matric" label="Matric / Reg Number" hint="Contact campus support to update verified matric records.">
              <ErInput id="settings-matric" value={user?.studentId || 'Not set'} disabled />
            </ErFormField>
          </div>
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

      {/* Password & Security */}
      <ErCard padding="lg">
        <form onSubmit={handleChangePassword} className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-er-text">Password &amp; Security</h2>
            <p className="text-xs text-er-muted">Set or update your password for email sign-in.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ErFormField id="settings-new-password" label="New password" required>
              <div className="relative">
                <ErInput
                  id="settings-new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="pr-14"
                  required
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] text-xs font-semibold text-er-muted hover:text-er-text px-2 py-1"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </ErFormField>
            <ErFormField
              id="settings-confirm-password"
              label="Confirm new password"
              error={passwordMismatch ? 'Passwords do not match' : undefined}
              required
            >
              <ErInput
                id="settings-confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat new password"
                hasError={passwordMismatch}
                required
              />
            </ErFormField>
          </div>
          <ErButton type="submit" variant="secondary" isLoading={changingPassword} loadingLabel="Updating…">
            Update password
          </ErButton>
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
