'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { useAppStore } from '@/lib/store';
import { ErSkeletonDashboardHome } from '@/components/er';

interface RunnerGuardProps {
  children: React.ReactNode;
}

export function RunnerGuard({ children }: RunnerGuardProps) {
  const router = useRouter();
  const user = useAppStore((state) => state.user);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (!user) {
      return;
    }

    if (user.role !== 'runner' && user.role !== 'admin') {
      toast('Complete student Runner verification to access the Runner dashboard.', {
        id: 'runner-verify-redirect',
      });
      router.replace('/dashboard/verify');
      return;
    }

    setChecking(false);
  }, [user, router]);

  if (checking) {
    return (
      <div className="py-4">
        <ErSkeletonDashboardHome />
      </div>
    );
  }

  return <>{children}</>;
}
