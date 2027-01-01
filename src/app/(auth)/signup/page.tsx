'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { resolvePostAuthRoute } from '@/lib/roleRedirect';
import toast from 'react-hot-toast';
import {
  ErAuthSplit,
  ErBanner,
  ErButton,
  ErFormField,
  ErInput,
  ErSkeletonFormCard,
} from '@/components/er';

function SignupFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRole = searchParams.get('role') === 'runner' ? 'runner' : 'user';

  const [role, setRole] = useState<'user' | 'runner'>(initialRole);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [matric, setMatric] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  React.useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!active || !session?.user?.id) return;
      const { data: profile } = await supabase
        .from('profiles')
        .select('role, verification_status')
        .eq('id', session.user.id)
        .maybeSingle();
      if (!active) return;
      const { destination } = resolvePostAuthRoute({
        profileRole: profile?.role ?? null,
        verificationStatus: profile?.verification_status ?? null,
      });
      router.replace(destination);
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, [router]);

  const passwordMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedMatric = matric.trim().toUpperCase();
    const matricRegex = /^\d{2}\/([A-Z]{2,5}\/)+\d{3,4}$/;

    if (!fullName.trim() || !email.trim() || !phone.trim()) {
      toast.error('Please fill in all required fields.');
      return;
    }
    if (!matricRegex.test(cleanedMatric)) {
      toast.error('Matric format must look like 20/ENG/123 or 21/MS/CO/123.');
      return;
    }
    if (password.length < 6) {
      toast.error('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const callbackUrl = `${window.location.origin}/auth/callback?intent=${role}`;
      const { data: authData, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: callbackUrl,
          data: {
            full_name: fullName.trim(),
            student_id: cleanedMatric,
            phone_number: phone.trim(),
            role,
            intended_role: role,
          },
        },
      });
      if (signUpError) throw signUpError;

      // Supabase returns empty identities with no error when email already exists + confirm-email is enabled
      if (authData.user && Array.isArray(authData.user.identities) && authData.user.identities.length === 0) {
        toast.error('An account with this email already exists. Please sign in instead.');
        setLoading(false);
        return;
      }

      if (authData.session && authData.user) {
        await supabase.from('profiles').upsert(
          {
            id: authData.user.id,
            full_name: fullName.trim(),
            student_id: cleanedMatric,
            phone_number: phone.trim(),
            role: 'user',
            verification_status: 'unverified',
          },
          { onConflict: 'id', ignoreDuplicates: true },
        );
        await supabase
          .from('wallets')
          .upsert({ user_id: authData.user.id, balance: 0 }, { onConflict: 'user_id', ignoreDuplicates: true });

        const { destination } = resolvePostAuthRoute({
          profileRole: 'user',
          intendedRole: role,
          preferredIntent: role,
        });
        toast.success(
          role === 'runner'
            ? 'Account created! Complete Student ID verification to start running.'
            : 'Account created!',
        );
        router.replace(destination);
        return;
      }

      setSubmitted(true);
      setResendCooldown(30);
      toast.success('Account created! Check your email to verify.');
    } catch (err: any) {
      const msg = err?.message || 'Registration failed';
      toast.error(
        msg.toLowerCase().includes('rate')
          ? 'Email rate limit reached. Please wait a minute and try again.'
          : msg,
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!email.trim() || resendCooldown > 0) return;
    setResending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?intent=${role}`,
        },
      });
      if (error) throw error;
      setResendCooldown(30);
      toast.success('Verification email resent! Check your inbox and spam folder.');
    } catch (err: any) {
      const msg = err?.message || 'Could not resend verification email';
      toast.error(msg.toLowerCase().includes('rate') ? 'Too many email requests. Please wait a minute and try again.' : msg);
    } finally {
      setResending(false);
    }
  };

  const handleGoogleSignup = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback?intent=${role}`,
        },
      });
      if (error) throw error;
    } catch (err: any) {
      toast.error(err?.message || 'Google sign up failed');
      setLoading(false);
    }
  };

  return (
    <ErAuthSplit
      headlineTop={'Your campus.\nYour errands.'}
      headlineAccent="Already handled."
      description="Verified student Runners. Escrow-protected payments. Delivery confirmed with a 4-digit PIN."
    >
      {submitted ? (
        <div className="space-y-5">
          <h2 className="text-3xl font-bold text-er-text">Check your email</h2>
          <ErBanner variant="info">
            We sent an activation link to <strong>{email}</strong>. Confirm your email to sign in.
          </ErBanner>
          <div className="space-y-3">
            <ErButton
              variant="secondary"
              fullWidth
              isLoading={resending}
              loadingLabel="Resending…"
              disabled={resendCooldown > 0}
              onClick={handleResendVerification}
            >
              {resendCooldown > 0
                ? `Resend verification email (${resendCooldown}s)`
                : 'Resend verification email'}
            </ErButton>
            <Link href="/login" className="block">
              <ErButton variant="primary" fullWidth>
                Back to Sign In
              </ErButton>
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-3xl font-bold text-er-text tracking-tight">Create Campus Account</h2>
            <p className="text-sm text-er-muted">One account for requesting and running errands.</p>
          </div>

          {/* Role Switcher */}
          <div
            role="radiogroup"
            aria-label="Account role"
            className="grid grid-cols-2 rounded-er-control border border-er-border-input bg-er-surface overflow-hidden"
          >
            <button
              type="button"
              role="radio"
              aria-checked={role === 'user'}
              onClick={() => setRole('user')}
              className={`min-h-[44px] text-sm font-semibold transition-colors ${
                role === 'user' ? 'bg-[var(--seg-active-bg)] text-[var(--seg-active-text)]' : 'text-er-text hover:bg-er-surface-hover'
              }`}
            >
              Requester
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={role === 'runner'}
              onClick={() => setRole('runner')}
              className={`min-h-[44px] text-sm font-semibold transition-colors ${
                role === 'runner' ? 'bg-[var(--seg-active-bg)] text-[var(--seg-active-text)]' : 'text-er-text hover:bg-er-surface-hover'
              }`}
            >
              Campus Runner
            </button>
          </div>

          <form onSubmit={handleSignup} className="space-y-4">
            <ErFormField id="signup-name" label="Full Legal Name" required>
              <ErInput
                id="signup-name"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Adeola Okon"
                required
              />
            </ErFormField>

            <ErFormField id="signup-email" label="Student Email" required>
              <ErInput
                id="signup-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@uniuyo.edu.ng"
                required
              />
            </ErFormField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ErFormField id="signup-matric" label="Matric / Reg Number" hint="Matric format: 20/ENG/123" required>
                <ErInput
                  id="signup-matric"
                  value={matric}
                  onChange={(e) => setMatric(e.target.value)}
                  placeholder="20/ENG/123"
                  required
                />
              </ErFormField>

              <ErFormField id="signup-phone" label="Phone Number" required>
                <ErInput
                  id="signup-phone"
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="080 0000 0000"
                  required
                />
              </ErFormField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ErFormField id="signup-password" label="Password" required>
                <div className="relative">
                  <ErInput
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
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
                id="signup-confirm"
                label="Confirm Password"
                error={passwordMismatch ? 'Passwords do not match' : undefined}
                required
              >
                <ErInput
                  id="signup-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••"
                  hasError={passwordMismatch}
                  required
                />
              </ErFormField>
            </div>

            <ErButton type="submit" variant="primary" fullWidth isLoading={loading}>
              Create Account
            </ErButton>
          </form>

          <ErButton variant="secondary" fullWidth disabled={loading} onClick={handleGoogleSignup}>
            Sign up with Google
          </ErButton>

          <p className="text-center text-sm text-er-muted">
            Already registered?{' '}
            <Link
              href={role === 'runner' ? '/login?intent=runner' : '/login'}
              className="font-semibold text-er-green-text underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      )}
    </ErAuthSplit>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-er-bg p-6">
          <div className="w-full max-w-[440px]">
            <ErSkeletonFormCard fields={5} />
          </div>
        </div>
      }
    >
      <SignupFormContent />
    </Suspense>
  );
}
