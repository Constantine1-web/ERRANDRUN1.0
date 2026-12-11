'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { Eye, EyeOff } from 'lucide-react';
import { ErAuthSplit, ErBanner, ErButton, ErFormField, ErInput } from '@/components/er';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Safety net: exchange PKCE ?code= if the user landed directly on /reset-password?code=...
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('code');
    if (code) {
      supabase.auth.exchangeCodeForSession(code).catch((err) => {
        setErrorMsg(err?.message || 'Reset link is invalid or has expired. Please request a new one.');
      });
    }
  }, []);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!newPassword || !confirmPassword) {
      setErrorMsg('Please complete both password fields.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    if (newPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    try {
      setLoading(true);
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) throw error;
      setCompleted(true);
      toast.success('Password updated successfully');
      setTimeout(() => {
        router.push('/login');
      }, 1800);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ErAuthSplit
      headlineTop={'Back on campus\nin'}
      headlineAccent="seconds."
      description="Choose a new password for your UniUyo Errand Run account. Your wallet and errand history stay protected."
    >
      {completed ? (
        <div className="space-y-5">
          <h2 className="text-3xl font-bold text-er-text tracking-tight">Password updated</h2>
          <ErBanner variant="info">
            Your password has been updated. Redirecting you to Sign in…
          </ErBanner>
          <ErButton variant="primary" fullWidth onClick={() => router.push('/login')}>
            Go to Sign in
          </ErButton>
        </div>
      ) : (
        <form onSubmit={handleUpdatePassword} className="space-y-5" noValidate>
          <div className="space-y-1.5">
            <h2 className="text-3xl font-bold text-er-text tracking-tight">Set a new password</h2>
            <p className="text-sm text-er-muted">Enter a new secure password for your Errand Run account.</p>
          </div>

          {errorMsg && <ErBanner variant="danger">{errorMsg}</ErBanner>}

          <ErFormField id="reset-new-password" label="New password" required>
            <div className="relative">
              <ErInput
                id="reset-new-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="At least 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="pr-12"
                required
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-er-control text-er-muted hover:text-er-text"
              >
                {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>
          </ErFormField>

          <ErFormField id="reset-confirm-password" label="Confirm password" required>
            <ErInput
              id="reset-confirm-password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Repeat new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </ErFormField>

          <ErButton
            type="submit"
            variant="primary"
            fullWidth
            isLoading={loading}
            loadingLabel="Updating…"
          >
            Update password
          </ErButton>

          <p className="text-center text-sm text-er-muted pt-1">
            Remember your password?{' '}
            <Link href="/login" className="font-semibold text-er-green-text hover:underline">
              Sign in
            </Link>
          </p>
        </form>
      )}
    </ErAuthSplit>
  );
}
