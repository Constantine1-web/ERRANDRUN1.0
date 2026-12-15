'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { ErSkeletonDashboardHome } from '@/components/er';

export default function DashboardRootRedirectPage() {
  const router = useRouter();
  const user = useAppStore((state) => state.user);

  useEffect(() => {
    if (!user) return;
    if (user.role === 'admin') {
      router.replace('/dashboard/admin');
    } else if (user.role === 'runner') {
      router.replace('/dashboard/runner');
    } else {
      router.replace('/dashboard/user');
    }
  }, [user, router]);

  return (
    <div className="py-4">
      <ErSkeletonDashboardHome />
    </div>
  );
}
