'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import type { EmailOtpType } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabaseClient';
import {
  isSafeRelativePath,
  normalizeLoginIntent,
  resolvePostAuthRoute,
} from '@/lib/roleRedirect';
import { useAppStore } from '@/lib/store';
import toast from 'react-hot-toast';
import { ErButton, ErCard, ErSkeletonFormCard } from '@/components/er';

const SUPPORTED_OTP_TYPES = new Set<string>(['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email']);

export default function AuthCallbackPage() {
  const router = useRouter();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    const handleCallback = async () => {
      try {
        const url = new URL(window.location.href);
        const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));

        const code = url.searchParams.get('code');
        const tokenHash = url.searchParams.get('token_hash');
        const otpType = url.searchParams.get('type') || hashParams.get('type');
        const nextParam = url.searchParams.get('next');
        const intentParam = normalizeLoginIntent(url.searchParams.get('intent'));

        const error = url.searchParams.get('error') || hashParams.get('error');
        const errorDescription =
          url.searchParams.get('error_description') || hashParams.get('error_description');

        const safeExplicitNext = isSafeRelativePath(nextParam) ? nextParam : null;

        if (error) {
          const readable = (errorDescription || error).replace(/\+/g, ' ');
          setErrorMsg(readable);
          toast.error(readable);
          return;
        }

        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
        } else if (tokenHash && otpType && SUPPORTED_OTP_TYPES.has(otpType)) {
          const { error: otpError } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: otpType as EmailOtpType,
          });
          if (otpError) throw otpError;
        }

        // Wait briefly for implicit hash-fragment session hydration if applicable
        let session = (await supabase.auth.getSession()).data.session;
        if (!session) {
          await new Promise((resolve) => setTimeout(resolve, 400));
          session = (await supabase.auth.getSession()).data.session;
        }

        if (!session) {
          setErrorMsg('Your verification or sign-in link has expired. Please try again.');
          toast.error('Session not found or expired. Please try again.');
          return;
        }

        const authUser = session.user;

        if (otpType === 'recovery' || safeExplicitNext === '/reset-password') {
          toast.success('Verified! Choose your new password.');
          router.replace('/reset-password');
          return;
        }

        // Clear any stale client state from a previous user on this device
        useAppStore.getState().logout();

        // Look up authoritative profile role & ensure new OAuth/confirmed users have a clean starter profile
        const fetchProfile = async () => {
          const fullRes = await supabase
            .from('profiles')
            .select('role, verification_status, account_status')
            .eq('id', authUser.id)
            .maybeSingle();
          if (!fullRes.error) return fullRes.data;
          const baseRes = await supabase
            .from('profiles')
            .select('role, verification_status')
            .eq('id', authUser.id)
            .maybeSingle();
          return baseRes.data;
        };

        let profile: any = await fetchProfile();

        if (!profile) {
          const meta = (authUser.user_metadata || {}) as Record<string, any>;
          await supabase.from('profiles').upsert(
            {
              id: authUser.id,
              full_name: meta.full_name || meta.name || authUser.email?.split('@')[0] || 'Student',
              student_id: meta.student_id || null,
              phone_number: meta.phone_number || null,
              role: 'user',
              verification_status: 'unverified',
            },
            { onConflict: 'id', ignoreDuplicates: true },
          );
          await supabase
            .from('wallets')
            .upsert({ user_id: authUser.id, balance: 0 }, { onConflict: 'user_id', ignoreDuplicates: true });

          profile = (await fetchProfile()) ?? null;
        }

        if (profile?.role === 'suspended' || profile?.account_status === 'suspended') {
          await supabase.auth.signOut();
          setErrorMsg('Your account has been suspended by administration.');
          return;
        }

        const meta = (authUser.user_metadata || {}) as Record<string, any>;
        const intendedRole = (meta.intended_role || meta.role || null) as string | null;

        const { destination, requiresRunnerVerification } = resolvePostAuthRoute({
          profileRole: profile?.role ?? null,
          verificationStatus: profile?.verification_status ?? null,
          intendedRole,
          preferredIntent: intentParam,
          explicitNext: safeExplicitNext,
        });

        if (requiresRunnerVerification) {
          toast.success('Account verified! Complete your Runner ID check to accept errands.');
        } else {
          toast.success('Successfully signed in!');
        }

        router.replace(destination);
      } catch (err: any) {
        setErrorMsg(err?.message || 'An error occurred during sign in');
        toast.error('Authentication failed. Please try again.');
      }
    };

    handleCallback();
  }, [router]);

  return (
    <div className="min-h-screen bg-er-bg text-er-text flex items-center justify-center p-6">
      <div className="w-full max-w-[440px]">
        {errorMsg ? (
          <ErCard padding="lg" className="text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-er-danger-soft text-er-danger-text mx-auto flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-bold text-er-text">Verification failed</h1>
            <p className="text-sm text-er-muted">{errorMsg}</p>
            <ErButton variant="primary" fullWidth onClick={() => router.push('/login')}>
              Back to Sign In
            </ErButton>
          </ErCard>
        ) : (
          <ErSkeletonFormCard fields={3} />
        )}
      </div>
    </div>
  );
}
