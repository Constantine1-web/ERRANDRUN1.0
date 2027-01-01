import { useEffect, useCallback, useRef } from 'react';
import { useAppStore } from '@/lib/store';
import { supabase } from '@/lib/supabaseClient';

/**
 * Hook for tracking user sessions with non-blocking logging
 */
export function useSessionTracker() {
  const { user, session, setSession } = useAppStore();
  const sessionIdRef = useRef<string | null>(null);

  const logoutSession = useCallback(async () => {
    if (!sessionIdRef.current || !user) return;

    const loginAt = session?.loginAt;
    const loginTime = loginAt ? new Date(loginAt) : new Date();
    const logoutTime = new Date();
    const durationSeconds = Math.floor((logoutTime.getTime() - loginTime.getTime()) / 1000);

    const payload = {
      sessionId: sessionIdRef.current,
      logoutAt: logoutTime.toISOString(),
      durationSeconds,
    };

    try {
      const { data: { session: activeSession } } = await supabase.auth.getSession();
      if (!activeSession?.access_token) return;
      await fetch('/api/session-logger', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeSession.access_token}`,
        },
        body: JSON.stringify(payload),
        keepalive: true,
      });
    } catch {
      // Non-blocking telemetry
    }

    sessionIdRef.current = null;
  }, [session, user]);

  // Initialize session on mount
  useEffect(() => {
    if (!user) return;

    const initializeSession = async () => {
      try {
        const { data, error } = await supabase
          .from('sessions')
          .insert([
            {
              user_id: user.id,
              login_at: new Date().toISOString(),
              ip_address: 'unknown',
              user_agent: navigator.userAgent,
              device_type: getDeviceType(),
            },
          ])
          .select('id')
          .single();

        if (error) return;

        if (data) {
          sessionIdRef.current = data.id;
          setSession({
            id: data.id,
            loginAt: new Date().toISOString(),
            userId: user.id,
          });
        }
      } catch {
        // Non-blocking telemetry
      }
    };

    initializeSession();
  }, [user, setSession]);

  // Handle visibility change (backgrounding on mobile)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        logoutSession();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [logoutSession]);

  // Handle page unload
  useEffect(() => {
    const handleBeforeUnload = () => {
      logoutSession();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [logoutSession]);

  return { sessionIdRef, logoutSession };
}

function getDeviceType(): string {
  if (/mobile|android|iphone|ipad|phone/i.test(navigator.userAgent)) {
    return 'mobile';
  }
  if (/tablet|ipad|android/i.test(navigator.userAgent)) {
    return 'tablet';
  }
  return 'desktop';
}
