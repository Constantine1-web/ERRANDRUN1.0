'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabaseClient';
import toast from 'react-hot-toast';
import {
  ErAuthSplit,
  ErBanner,
  ErButton,
  ErFormField,
  ErInput,
  ErModal,
} from '@/components/er';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [magicLinkSent, setMagicLinkSent] = useState(false);

  // Forgot password modal
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSubmitted, setForgotSubmitted] = useState(false);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      toast.error('Please enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      toast.success('Signed in successfully');
      window.location.href = '/dashboard/user';
    } catch (err: any) {
      toast.error(err?.message || 'Sign in failed');
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) throw error;
    } catch (err: any) {
      toast.error(err?.message || 'Google sign in failed');
      setLoading(false);
    }
  };

  const handleMagicLink = async () => {
    if (!email.trim()) {
      toast.error('Enter your email address first.');
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) throw error;
      setMagicLinkSent(true);
      toast.success('Magic link sent to your email');
    } catch (err: any) {
      toast.error(err?.message || 'Could not send magic link');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) {
      toast.error('Enter your email address.');
      return;
    }
    setForgotLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setForgotSubmitted(true);
      toast.success('Password reset link sent');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to send reset link');
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <ErAuthSplit
      headlineTop={'Your campus.\nYour errands.'}
      headlineAccent="Already handled."
      description="Verified student Runners. Escrow-protected payments. Delivery confirmed with a 4-digit PIN."
    >
      {magicLinkSent ? (
        <div className="space-y-5">
          <h2 className="text-3xl font-bold text-er-text">Check your email</h2>
          <ErBanner variant="info">
            We sent a sign-in magic link to <strong>{email}</strong>. Open it to continue.
          </ErBanner>
          <ErButton variant="secondary" fullWidth onClick={() => setMagicLinkSent(false)}>
            Back to Sign In
          </ErButton>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-3xl font-bold text-er-text tracking-tight">Sign in</h2>
            <p className="text-sm text-er-muted">Use your student account to continue.</p>
          </div>

          <form onSubmit={handlePasswordLogin} className="space-y-4">
            <ErFormField id="login-email" label="Email Address" required>
              <ErInput
                id="login-email"
                type="email"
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
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pr-16"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-er-muted hover:text-er-text px-2 py-1"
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

          <div className="grid grid-cols-2 gap-3">
            <ErButton variant="secondary" disabled={loading} onClick={handleGoogleLogin}>
              Google
            </ErButton>
            <ErButton variant="secondary" disabled={loading} onClick={handleMagicLink}>
              Magic Link
            </ErButton>
          </div>

          <p className="text-center text-sm text-er-muted">
            New here?{' '}
            <Link href="/signup" className="font-semibold text-er-green-text underline">
              Create student account
            </Link>
          </p>
        </div>
      )}

      {/* Reset Password Modal (PDF 2 Page 4) */}
      <ErModal
        open={showForgotModal}
        title="Reset your password"
        subtitle="Enter your email and we will send a reset link."
        onClose={() => setShowForgotModal(false)}
      >
        {forgotSubmitted ? (
          <div className="space-y-4">
            <ErBanner variant="info">
              Reset link sent to <strong>{forgotEmail}</strong>. Check your inbox.
            </ErBanner>
            <ErButton variant="secondary" fullWidth onClick={() => setShowForgotModal(false)}>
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
