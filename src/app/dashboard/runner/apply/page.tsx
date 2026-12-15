'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ErSkeletonFormCard } from '@/components/er';

/**
 * Legacy onboarding route consolidated into /dashboard/verify so all ID & selfie
 * uploads pass through one verified storage + runner_apps pipeline.
 */
export default function RunnerApplicationRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/dashboard/verify');
  }, [router]);

  return (
    <div className="max-w-md mx-auto py-8">
      <ErSkeletonFormCard fields={4} />
    </div>
  );
}
