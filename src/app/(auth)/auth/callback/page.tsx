'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import {
  isSafeRelativePath,
  normalizeLoginIntent,
  resolvePostAuthRoute,
} from '@/lib/roleRedirect';
import toast from 'react-hot-toast';
import { ErButton, ErCard, ErSkeletonFormCard } from '@/components/er';

export default function AuthCallbackPage() {
  const router = useRouter();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const handleCallback = async () => {
      try {
        const url = new URL(window.location.href);
        const code = url.searchParams.get('code');
        const nextParam = url.searchParams.get('next');
        const intentParam = normalizeLoginIntent(url.searchParams.get('intent'));
        const error = url.searchParams.get('error');
        const errorDescription = url.searchParams.get('error_description');

        const safeExplicitNext = isSafeRelativePath(nextParam) ? nextParam : null;

        if (error) {
          setErrorMsg(errorDescription || error);
          toast.error(errorDescription || error);
          setTimeout(() => router.push('/login'), 3000);
          return;
        }

        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) {
            throw exchangeError;
          }
        }

        // Wait briefly for hash-fragment session hydration if applicable
        await new Promise((resolve) => setTimeout(resolve, 350));

        const { data, error: sessionError } = await supabase.auth.getSession();

        if (sessionError || !data.session) {
          toast.error('Session not found or expired. Please try again.');
          router.push('/login');
          return;
        }

        const authUser = data.session.user;

        if (safeExplicitNext === '/reset-password') {
          toast.success('Verified! Choose your new password.');
          router.replace('/reset-password');
          return;
        }

        // Look up authoritative profile role & ensure new OAuth users have a clean starter profile
        let { data: profile } = await supabase
          .from('profiles')
          .select('role, verification_status')
          .eq('id', authUser.id)
          .maybeSingle();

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

          const { data: createdProfile } = await supabase
            .from('profiles')
            .select('role, verification_status')
            .eq('id', authUser.id)
            .maybeSingle();
          profile = createdProfile ?? null;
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
        setTimeout(() => router.push('/login'), 3000);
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
