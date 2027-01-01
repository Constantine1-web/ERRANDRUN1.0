'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { useAppStore } from '@/lib/store';
import { ErAuthSplit, ErBanner, ErButton, ErFormField, ErInput, ErSkeletonFormCard } from '@/components/er';

type RecoveryState = 'checking' | 'ready' | 'invalid';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [recoveryState, setRecoveryState] = useState<RecoveryState>('checking');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const checkedRef = useRef(false);

  useEffect(() => {
    if (checkedRef.current) return;
    checkedRef.current = true;

    let active = true;
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && session) {
        setRecoveryState('ready');
      }
    });

    const verifyRecoverySession = async () => {
      try {
        const url = new URL(window.location.href);
        const code = url.searchParams.get('code');
        const tokenHash = url.searchParams.get('token_hash');
        const type = url.searchParams.get('type');

        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else if (tokenHash && type === 'recovery') {
          const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
          if (error) throw error;
        }

        let { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          await new Promise((r) => setTimeout(r, 350));
          session = (await supabase.auth.getSession()).data.session;
        }

        if (!active) return;
        setRecoveryState(session ? 'ready' : 'invalid');
      } catch (err: any) {
        if (!active) return;
        setErrorMsg(err?.message || 'Reset link is invalid or has expired. Please request a new one.');
        setRecoveryState('invalid');
      }
    };

    verifyRecoverySession();

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const passwordMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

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
      await supabase.auth.signOut();
      useAppStore.getState().logout();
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
      {recoveryState === 'checking' ? (
        <ErSkeletonFormCard fields={2} />
      ) : recoveryState === 'invalid' ? (
        <div className="space-y-5 text-center">
          <div className="w-12 h-12 rounded-full bg-er-danger-soft text-er-danger-text mx-auto flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-bold text-er-text tracking-tight">Reset link expired</h2>
          <p className="text-sm text-er-muted">
            {errorMsg || 'This password reset link is invalid or has already been used. Request a fresh link from Sign in.'}
          </p>
          <Link href="/login" className="block">
            <ErButton variant="primary" fullWidth>
              Back to Sign in
            </ErButton>
          </Link>
        </div>
      ) : completed ? (
        <div className="space-y-5">
          <h2 className="text-3xl font-bold text-er-text tracking-tight">Password updated</h2>
          <ErBanner variant="info">
            Your password has been updated. Please sign in with your new password…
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
                autoComplete="new-password"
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

          <ErFormField
            id="reset-confirm-password"
            label="Confirm password"
            error={passwordMismatch ? 'Passwords do not match' : undefined}
            required
          >
            <ErInput
              id="reset-confirm-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Repeat new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              hasError={passwordMismatch}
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
