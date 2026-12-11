'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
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
        const error = url.searchParams.get('error');
        const errorDescription = url.searchParams.get('error_description');

        // Only allow safe relative redirect paths starting with '/'
        const safeNext =
          nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
            ? nextParam
            : '/dashboard/user';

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
        await new Promise((resolve) => setTimeout(resolve, 400));

        const { data, error: sessionError } = await supabase.auth.getSession();

        if (sessionError || !data.session) {
          toast.error('Session not found or expired. Please try again.');
          router.push('/login');
          return;
        }

        toast.success(
          safeNext === '/reset-password'
            ? 'Verified! Choose your new password.'
            : 'Successfully signed in!',
        );
        router.replace(safeNext);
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
