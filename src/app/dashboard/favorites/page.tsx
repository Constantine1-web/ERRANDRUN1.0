'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Heart } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { formatCurrency } from '@/utils/pricing';
import { ErButton, ErCard, ErListRow, ErSkeletonListRows } from '@/components/er';

interface FavoriteRun {
  id: string;
  title: string;
  category: string;
  pickup_location: string;
  delivery_location: string;
  total_fee: number;
}

export default function FavoritesPage() {
  const router = useRouter();
  const [recentCompleted, setRecentCompleted] = useState<FavoriteRun[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { data } = await supabase
          .from('errands')
          .select('id, title, category, pickup_location, delivery_location, total_fee')
          .eq('requester_id', user.id)
          .eq('status', 'completed')
          .order('created_at', { ascending: false })
          .limit(8);
        if (data) setRecentCompleted(data);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl sm:text-[40px] font-bold tracking-tight text-er-text leading-tight">
            Favorites
          </h1>
          <p className="text-sm text-er-muted">Re-order your frequent campus errands in one click.</p>
        </div>
        <ErButton variant="primary" onClick={() => router.push('/dashboard/errands/new')}>
          New errand
        </ErButton>
      </div>

      <ErCard padding="md">
        {loading ? (
          <ErSkeletonListRows rows={4} showBadge={false} />
        ) : recentCompleted.length === 0 ? (
          <div className="py-10 text-center space-y-4">
            <div className="w-11 h-11 rounded-er-control bg-er-done-bg text-er-muted mx-auto flex items-center justify-center">
              <Heart className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="text-base font-bold text-er-text">No saved runs yet</p>
            <p className="text-sm text-er-muted">
              Completed errands will appear here so you can quickly request them again.
            </p>
            <ErButton variant="primary" onClick={() => router.push('/dashboard/errands/new')}>
              Request an errand
            </ErButton>
          </div>
        ) : (
          <div>
            {recentCompleted.map((item) => (
              <ErListRow
                key={item.id}
                title={item.title}
                subtitle={`${item.pickup_location} to ${item.delivery_location}`}
                amount={formatCurrency(item.total_fee)}
                actionLabel="Request again"
                actionVariant="primary"
                onAction={() =>
                  router.push(
                    `/dashboard/errands/new?category=${encodeURIComponent(item.category)}&q=${encodeURIComponent(item.title)}`
                  )
                }
              />
            ))}
          </div>
        )}
      </ErCard>
    </div>
  );
}
