'use client';

import React, { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { authFetch } from '@/lib/apiClient';
import { useAppStore } from '@/lib/store';
import { useSessionTracker } from '@/hooks/useSessionTracker';
import toast from 'react-hot-toast';
import { ErShell, type ShellMode } from '@/components/er';
import { ActiveErrandGPSManager } from '@/components/tracking/ActiveErrandGPSManager';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, setUser, logout } = useAppStore();

  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [isRunnerOnline, setIsRunnerOnline] = useState(true);

  useSessionTracker();

  const isRunnerRoute = pathname?.startsWith('/dashboard/runner') && !pathname?.startsWith('/dashboard/runner/apply');
  const [activeMode, setActiveMode] = useState<ShellMode>(isRunnerRoute ? 'runner' : 'requester');

  useEffect(() => {
    if (pathname?.startsWith('/dashboard/runner') && !pathname?.startsWith('/dashboard/runner/apply')) {
      setActiveMode('runner');
      if (typeof window !== 'undefined') sessionStorage.setItem('er-shell-mode', 'runner');
    } else if (pathname?.startsWith('/dashboard/user') || pathname?.startsWith('/dashboard/errands')) {
      setActiveMode('requester');
      if (typeof window !== 'undefined') sessionStorage.setItem('er-shell-mode', 'requester');
    }
  }, [pathname]);

  // Fetch user profile, verification status, and wallet balance
  useEffect(() => {
    let active = true;

    const { data: authListener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      if (event === 'SIGNED_OUT' || !nextSession) {
        logout();
        const nextQuery = pathname?.startsWith('/dashboard') ? `?next=${encodeURIComponent(pathname)}` : '';
        router.replace(`/login${nextQuery}`);
      }
    });

    const fetchUserAndVerify = async () => {
      try {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (!active) return;
        if (sessionError || !session) {
          logout();
          const nextQuery = pathname?.startsWith('/dashboard') ? `?next=${encodeURIComponent(pathname)}` : '';
          router.replace(`/login${nextQuery}`);
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .maybeSingle();

        if (!active) return;

        if (!profileError && profile) {
          if (profile.role === 'suspended' || profile.account_status === 'suspended') {
            await supabase.auth.signOut();
            logout();
            toast.error('Your account has been suspended by administration.');
            router.push('/');
            return;
          }

          const expiresAt = profile.verification_expires_at
            ? new Date(profile.verification_expires_at)
            : null;
          const isExpired = expiresAt ? expiresAt < new Date() : false;

          let updatedVerificationStatus = profile.verification_status;
          let updatedRole = profile.role;

          if (isExpired && profile.verification_status === 'verified') {
            updatedVerificationStatus = 'expired';
            if (profile.role === 'runner') {
              updatedRole = 'user';
            }
            await supabase
              .from('profiles')
              .update({ verification_status: 'expired', role: updatedRole })
              .eq('id', session.user.id);
            toast.error('Student verification expired. Re-verify to unlock runner mode.');
          }

          setIsRunnerOnline(profile.runner_status !== 'offline');

          // Preserve runner mode on neutral shared pages (Wallet, Messages, Profile, Support, Settings)
          if (
            !pathname?.startsWith('/dashboard/user') &&
            !pathname?.startsWith('/dashboard/errands') &&
            !pathname?.startsWith('/dashboard/runner/apply')
          ) {
            const storedMode = typeof window !== 'undefined' ? sessionStorage.getItem('er-shell-mode') : null;
            if (storedMode === 'runner' || (!storedMode && updatedRole === 'runner')) {
              setActiveMode('runner');
            } else if (storedMode === 'requester') {
              setActiveMode('requester');
            }
          }

          setUser({
            id: session.user.id,
            email: session.user.email || '',
            fullName: profile.full_name || 'Student',
            role: updatedRole || 'user',
            verificationStatus: updatedVerificationStatus || 'pending',
            studentId: profile.student_id || undefined,
            phoneNumber: profile.phone_number || undefined,
            avatarUrl: profile.avatar_url || undefined,
          });
        } else {
          const meta = (session.user.user_metadata || {}) as Record<string, any>;
          const fallbackName = meta.full_name || meta.name || session.user.email?.split('@')[0] || 'Student';
          await supabase.from('profiles').upsert(
            {
              id: session.user.id,
              full_name: fallbackName,
              student_id: meta.student_id || null,
              phone_number: meta.phone_number || null,
              role: 'user',
              verification_status: 'unverified',
            },
            { onConflict: 'id', ignoreDuplicates: true },
          );
          setUser({
            id: session.user.id,
            email: session.user.email || '',
            fullName: fallbackName,
            role: 'user',
            verificationStatus: 'unverified',
            studentId: meta.student_id || undefined,
            phoneNumber: meta.phone_number || undefined,
          });
        }

        const walletRes = await authFetch('/api/wallet/summary')
          .then((r) => r.json())
          .catch(() => null);

        if (walletRes?.success && walletRes.wallet) {
          setWalletBalance(Number(walletRes.wallet.balance || 0));
        } else {
          const { data: wallet } = await supabase
            .from('wallets')
            .select('balance')
            .eq('user_id', session.user.id)
            .maybeSingle();
          setWalletBalance(wallet ? Number(wallet.balance || 0) : 0);
        }
      } catch (err) {
        console.warn('DashboardLayout session sync warning:', err);
        setWalletBalance((prev) => (prev === null ? 0 : prev));
      }
    };

    fetchUserAndVerify();

    const onWalletUpdated = () => {
      authFetch('/api/wallet/summary')
        .then((r) => r.json())
        .then((res) => {
          if (res?.success && res.wallet) {
            setWalletBalance(Number(res.wallet.balance || 0));
          }
        })
        .catch(() => {});
    };

    window.addEventListener('er-wallet-updated', onWalletUpdated);
    return () => {
      active = false;
      authListener.subscription.unsubscribe();
      window.removeEventListener('er-wallet-updated', onWalletUpdated);
    };
  }, [router, setUser, logout, pathname]);

  const handleModeSwitch = (target: ShellMode) => {
    setActiveMode(target);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('er-shell-mode', target);
    }
    if (target === 'runner') {
      if (user?.role === 'runner' || user?.role === 'admin') {
        router.push('/dashboard/runner');
      } else {
        router.push('/dashboard/verify');
      }
    } else {
      router.push('/dashboard/user');
    }
  };

  const handleToggleRunnerOnline = async () => {
    if (!user?.id) return;
    const nextStatus = isRunnerOnline ? 'offline' : 'online';
    setIsRunnerOnline(!isRunnerOnline);
    const { error } = await supabase
      .from('profiles')
      .update({ runner_status: nextStatus })
      .eq('id', user.id);

    if (error) {
      setIsRunnerOnline(isRunnerOnline);
      toast.error('Could not update duty status');
    } else {
      toast.success(nextStatus === 'online' ? 'You are now on duty' : 'You are now offline');
    }
  };

  // Full-bleed split screen for Verify Student ID (PDF 1 Page 3)
  // and dedicated Admin Operations shell (PDF Page 9)
  if (pathname === '/dashboard/verify' || pathname?.startsWith('/dashboard/admin')) {
    return <>{children}</>;
  }

  const nameParts = (user?.fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const initials =
    nameParts.length >= 2
      ? `${nameParts[0][0]}${nameParts[1][0]}`.toUpperCase()
      : nameParts.length === 1
      ? nameParts[0].slice(0, 2).toUpperCase()
      : 'ER';

  return (
    <ErShell
      mode={activeMode}
      onModeSwitch={handleModeSwitch}
      userId={user?.id}
      walletBalance={walletBalance}
      userInitials={initials}
      unreadMessages={0}
      isRunnerOnline={isRunnerOnline}
      onToggleRunnerOnline={handleToggleRunnerOnline}
    >
      <ActiveErrandGPSManager>{children}</ActiveErrandGPSManager>
    </ErShell>
  );
}
