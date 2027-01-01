'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabaseClient';
import { useAppStore } from '@/lib/store';
import { ErSkeletonDashboardHome } from '@/components/er';

interface RunnerGuardProps {
  children: React.ReactNode;
}

export function RunnerGuard({ children }: RunnerGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const setUser = useAppStore((state) => state.setUser);
  const logout = useAppStore((state) => state.logout);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;

    const verifyRunnerRole = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!active) return;

      if (!session?.user?.id) {
        logout();
        const nextQuery = pathname ? `?next=${encodeURIComponent(pathname)}` : '';
        router.replace(`/login${nextQuery}`);
        return;
      }

      let profile: any = null;
      const fullRes = await supabase
        .from('profiles')
        .select('role, verification_status, full_name, student_id, phone_number, avatar_url, account_status')
        .eq('id', session.user.id)
        .maybeSingle();

      if (!fullRes.error) {
        profile = fullRes.data;
      } else {
        const baseRes = await supabase
          .from('profiles')
          .select('role, verification_status, full_name, student_id, phone_number, avatar_url')
          .eq('id', session.user.id)
          .maybeSingle();
        profile = baseRes.data;
      }

      if (!active) return;

      if (profile?.role === 'suspended' || profile?.account_status === 'suspended') {
        await supabase.auth.signOut();
        logout();
        toast.error('Your account has been suspended by administration.');
        router.replace('/');
        return;
      }

      const liveRole = profile?.role || 'user';
      if (liveRole !== 'runner' && liveRole !== 'admin') {
        toast('Complete student Runner verification to access the Runner dashboard.', {
          id: 'runner-verify-redirect',
        });
        router.replace('/dashboard/verify');
        return;
      }

      if (profile) {
        setUser({
          id: session.user.id,
          email: session.user.email || '',
          fullName: profile.full_name || 'Student',
          role: liveRole,
          verificationStatus: profile.verification_status || 'verified',
          studentId: profile.student_id || '',
          phoneNumber: profile.phone_number || '',
          avatarUrl: profile.avatar_url || undefined,
        });
      }

      setChecking(false);
    };

    verifyRunnerRole().catch(() => {
      if (active) router.replace('/dashboard/verify');
    });

    return () => {
      active = false;
    };
  }, [router, pathname, setUser, logout]);

  if (checking) {
    return (
      <div className="py-4">
        <ErSkeletonDashboardHome />
      </div>
    );
  }

  return <>{children}</>;
}
