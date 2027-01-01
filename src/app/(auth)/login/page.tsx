'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { useAppStore } from '@/lib/store';
import {
  isSafeRelativePath,
  normalizeLoginIntent,
  resolvePostAuthRoute,
  type LoginIntent,
} from '@/lib/roleRedirect';
import toast from 'react-hot-toast';
import {
  ErAuthSplit,
  ErBanner,
  ErButton,
  ErFormField,
  ErInput,
  ErModal,
  ErSkeletonFormCard,
} from '@/components/er';

function LoginFormContent() {
  const searchParams = useSearchParams();
  const initialIntent = normalizeLoginIntent(
    searchParams.get('intent') || searchParams.get('role'),
  );
  const explicitNextParam = searchParams.get('next');
  const safeNext = isSafeRelativePath(explicitNextParam) ? explicitNextParam : null;

  const [loginIntent, setLoginIntent] = useState<LoginIntent>(initialIntent);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resendingConfirm, setResendingConfirm] = useState(false);
  const [confirmCooldown, setConfirmCooldown] = useState(0);

  // Forgot password modal
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSubmitted, setForgotSubmitted] = useState(false);
  const [forgotCooldown, setForgotCooldown] = useState(0);

  React.useEffect(() => {
    if (forgotCooldown <= 0) return;
    const t = setTimeout(() => setForgotCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [forgotCooldown]);

  React.useEffect(() => {
    if (confirmCooldown <= 0) return;
    const t = setTimeout(() => setConfirmCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [confirmCooldown]);

  // Redirect already-signed-in users straight to their authorized workspace
  React.useEffect(() => {
    let active = true;
    const checkExistingSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!active || !session?.user?.id) return;

      const { data: profile } = await supabase
        .from('profiles')
        .select('role, verification_status')
        .eq('id', session.user.id)
        .maybeSingle();

      if (!active) return;
      const meta = (session.user.user_metadata || {}) as Record<string, any>;
      const { destination } = resolvePostAuthRoute({
        profileRole: profile?.role ?? null,
        verificationStatus: profile?.verification_status ?? null,
        intendedRole: (meta.intended_role || meta.role || null) as string | null,
        preferredIntent: initialIntent,
        explicitNext: safeNext,
      });
      window.location.replace(destination);
    };
    checkExistingSession().catch(() => {});
    return () => {
      active = false;
    };
  }, [initialIntent, safeNext]);

  const handleResendConfirmation = async () => {
    if (!unconfirmedEmail || confirmCooldown > 0) return;
    setResendingConfirm(true);
    try {
      const callbackUrl = new URL(`${window.location.origin}/auth/callback`);
      if (loginIntent !== 'auto') callbackUrl.searchParams.set('intent', loginIntent);
      if (safeNext) callbackUrl.searchParams.set('next', safeNext);

      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: unconfirmedEmail,
        options: { emailRedirectTo: callbackUrl.toString() },
      });
      if (error) throw error;
      setConfirmCooldown(30);
      toast.success('Verification email resent — check your inbox and spam folder.');
    } catch (err: any) {
      const msg = err?.message || 'Could not resend verification email';
      toast.error(
        msg.toLowerCase().includes('rate')
          ? 'Email rate limit reached. Please wait a minute and try again.'
          : msg,
      );
    } finally {
      setResendingConfirm(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      toast.error('Please enter your email and password.');
      return;
    }
    setLoading(true);
    setUnconfirmedEmail(null);
    try {
      const { data: authData, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      useAppStore.getState().logout();

      let profileRole: string | null = null;
      let verificationStatus: string | null = null;

      if (authData.user?.id) {
        let profile: any = null;
        const fullRes = await supabase
          .from('profiles')
          .select('role, verification_status, account_status')
          .eq('id', authData.user.id)
          .maybeSingle();

        if (!fullRes.error) {
          profile = fullRes.data;
        } else {
          const baseRes = await supabase
            .from('profiles')
            .select('role, verification_status')
            .eq('id', authData.user.id)
            .maybeSingle();
          profile = baseRes.data;
        }

        if (profile?.role === 'suspended' || profile?.account_status === 'suspended') {
          await supabase.auth.signOut();
          toast.error('Your account has been suspended by administration.');
          setLoading(false);
          return;
        }

        if (profile) {
          profileRole = profile.role ?? null;
          verificationStatus = profile.verification_status ?? null;
        }
      }

      const meta = (authData.user?.user_metadata || {}) as Record<string, any>;
      const intendedRole = (meta.intended_role || meta.role || null) as string | null;

      const { destination, requiresRunnerVerification } = resolvePostAuthRoute({
        profileRole,
        verificationStatus,
        intendedRole,
        preferredIntent: loginIntent,
        explicitNext: safeNext,
      });

      if (requiresRunnerVerification) {
        toast.success('Signed in — complete Runner ID verification to accept errands.');
      } else {
        toast.success('Signed in successfully');
      }

      window.location.href = destination;
    } catch (err: any) {
      const msg = err?.message || 'Sign in failed';
      if (msg.toLowerCase().includes('email not confirmed')) {
        setUnconfirmedEmail(email.trim());
      }
      toast.error(msg, { id: 'login-error' });
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      const callbackUrl = new URL(`${window.location.origin}/auth/callback`);
      if (loginIntent !== 'auto') {
        callbackUrl.searchParams.set('intent', loginIntent);
      }
      if (safeNext) {
        callbackUrl.searchParams.set('next', safeNext);
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: callbackUrl.toString() },
      });
      if (error) throw error;
    } catch (err: any) {
      toast.error(err?.message || 'Google sign in failed');
      setLoading(false);
    }
  };

  const sendResetLink = async () => {
    if (!forgotEmail.trim()) {
      toast.error('Enter your email address.');
      return;
    }
    setForgotLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      if (error) throw error;
      setForgotSubmitted(true);
      setForgotCooldown(30);
      toast.success('Password reset link sent — check your inbox and spam folder.');
    } catch (err: any) {
      const msg = err?.message || 'Failed to send reset link';
      toast.error(
        msg.toLowerCase().includes('rate')
          ? 'Email rate limit reached. Please wait a minute or configure custom SMTP in Supabase.'
          : msg,
      );
    } finally {
      setForgotLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendResetLink();
  };

  return (
    <ErAuthSplit
      headlineTop={'Your campus.\nYour errands.'}
      headlineAccent="Already handled."
      description="Verified student Runners. Escrow-protected payments. Delivery confirmed with a 4-digit PIN."
    >
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h2 className="text-3xl font-bold text-er-text tracking-tight">Sign in</h2>
          <p className="text-sm text-er-muted">Use your student account to continue.</p>
        </div>

        {/* Role destination preference (Auto uses saved profile role cleanly) */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-er-muted">Sign in destination</span>
          <div
            role="radiogroup"
            aria-label="Sign in destination"
            className="grid grid-cols-3 rounded-er-control border border-er-border-input bg-er-surface overflow-hidden"
          >
            {(
              [
                { value: 'auto', label: 'Auto' },
                { value: 'user', label: 'Requester' },
                { value: 'runner', label: 'Runner' },
              ] as const
            ).map((option) => {
              const checked = loginIntent === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  onClick={() => setLoginIntent(option.value)}
                  className={`min-h-[40px] text-xs font-semibold transition-colors ${
                    checked
                      ? 'bg-[var(--seg-active-bg)] text-[var(--seg-active-text)]'
                      : 'text-er-text hover:bg-er-surface-hover'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-er-muted">
            {loginIntent === 'auto'
              ? 'Automatically routes you to your Requester or Runner dashboard.'
              : loginIntent === 'runner'
              ? 'Takes verified Runners straight to Runner mode (or ID verification if pending).'
              : 'Opens the Requester side so you can post and track errands.'}
          </p>
        </div>

        <form onSubmit={handlePasswordLogin} className="space-y-4">
          {unconfirmedEmail && (
            <div className="space-y-2.5">
              <ErBanner variant="danger">
                Please confirm <strong>{unconfirmedEmail}</strong> before signing in.
              </ErBanner>
              <ErButton
                type="button"
                variant="secondary"
                size="sm"
                fullWidth
                isLoading={resendingConfirm}
                loadingLabel="Resending…"
                disabled={confirmCooldown > 0}
                onClick={handleResendConfirmation}
              >
                {confirmCooldown > 0
                  ? `Resend confirmation email (${confirmCooldown}s)`
                  : 'Resend confirmation email'}
              </ErButton>
            </div>
          )}

          <ErFormField id="login-email" label="Email Address" required>
            <ErInput
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@uniuyo.edu.ng"
              required
            />
          </ErFormField>

          <ErFormField
            id="login-password"
            label="Password"
            required
            labelRight={
              <button
                type="button"
                onClick={() => {
                  setForgotEmail(email);
                  setForgotSubmitted(false);
                  setShowForgotModal(true);
                }}
                className="text-xs font-semibold text-er-green-text underline"
              >
                Forgot password?
              </button>
            }
          >
            <div className="relative">
              <ErInput
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="pr-16"
                required
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] text-xs font-semibold text-er-muted hover:text-er-text px-2 py-1"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </ErFormField>

          <ErButton type="submit" variant="primary" fullWidth isLoading={loading}>
            Sign In to Account
          </ErButton>
        </form>

        <div className="flex items-center gap-3 text-xs text-er-muted">
          <span className="h-px flex-1 bg-er-border" />
          <span>Or continue with</span>
          <span className="h-px flex-1 bg-er-border" />
        </div>

        <ErButton variant="secondary" fullWidth disabled={loading} onClick={handleGoogleLogin}>
          Google
        </ErButton>

        <p className="text-center text-sm text-er-muted">
          New here?{' '}
          <Link
            href={loginIntent === 'runner' ? '/signup?role=runner' : '/signup'}
            className="font-semibold text-er-green-text underline"
          >
            Create student account
          </Link>
        </p>
      </div>

      {/* Reset Password Modal */}
      <ErModal
        open={showForgotModal}
        title="Reset your password"
        subtitle="Enter your email and we will send a reset link."
        onClose={() => setShowForgotModal(false)}
      >
        {forgotSubmitted ? (
          <div className="space-y-4">
            <ErBanner variant="info">
              Reset link sent to <strong>{forgotEmail}</strong>. Check your inbox and spam folder.
            </ErBanner>
            <ErButton
              variant="secondary"
              fullWidth
              isLoading={forgotLoading}
              loadingLabel="Resending…"
              disabled={forgotCooldown > 0}
              onClick={sendResetLink}
            >
              {forgotCooldown > 0 ? `Resend reset link (${forgotCooldown}s)` : 'Resend reset link'}
            </ErButton>
            <ErButton variant="primary" fullWidth onClick={() => setShowForgotModal(false)}>
              Back to Sign In
            </ErButton>
          </div>
        ) : (
          <form onSubmit={handleForgotPassword} className="space-y-4">
            <ErFormField id="forgot-email" label="Your Email Address" required>
              <ErInput
                id="forgot-email"
                type="email"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="student@uniuyo.edu.ng"
                required
              />
            </ErFormField>
            <ErButton type="submit" variant="primary" fullWidth isLoading={forgotLoading}>
              Send Reset Link
            </ErButton>
            <ErButton variant="secondary" fullWidth onClick={() => setShowForgotModal(false)}>
              Back to Sign In
            </ErButton>
          </form>
        )}
      </ErModal>
    </ErAuthSplit>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-er-bg p-6">
          <div className="w-full max-w-[440px]">
            <ErSkeletonFormCard fields={3} />
          </div>
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
