import { adminSupabase } from '@/lib/serverAuth';
import { ErBadge, ErCard, mapErrandStatusToBadge } from '@/components/er';
import { ThemeToggle } from '@/components/ThemeToggle';
import { GuestMapClient } from './GuestMapClient';
import { createHash } from 'crypto';
import { MapPin, Clock, User, Package } from 'lucide-react';

export default async function GuestTrackingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token: rawToken } = await params;

  if (!rawToken || rawToken.length < 16) {
    return <ErrorState message="Invalid or malformed tracking link." />;
  }

  const hash = createHash('sha256').update(rawToken).digest('hex');

  const { data: guest, error } = await adminSupabase
    .from('guest_recipients')
    .select(`
      name,
      expires_at,
      is_revoked,
      errands (
        id,
        status,
        title,
        pickup_location,
        delivery_location,
        pickup_coordinates,
        delivery_coordinates,
        created_at,
        runner_id
      )
    `)
    .eq('tracking_token_hash', hash)
    .single();

  if (error || !guest) {
    return <ErrorState message="Tracking link is invalid, expired, or has been revoked." />;
  }

  if (guest.is_revoked || new Date(guest.expires_at) < new Date()) {
    return <ErrorState message="This tracking link has expired or the errand is completed." />;
  }

  const errand = guest.errands as any;
  if (!errand) return <ErrorState message="Errand details unavailable." />;

  let runnerName = 'Waiting for Runner';
  if (errand.runner_id) {
    const { data: runner } = await adminSupabase
      .from('profiles')
      .select('full_name')
      .eq('id', errand.runner_id)
      .single();
    if (runner?.full_name) {
      runnerName = runner.full_name;
    }
  }

  let initialRunnerPos: { lat: number; lng: number } | null = null;
  let initialUpdatedAt: number | null = null;
  const { data: latestTrack } = await adminSupabase
    .from('errand_tracking')
    .select('current_location, timestamp')
    .eq('errand_id', errand.id)
    .not('current_location', 'is', null)
    .order('timestamp', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (
    latestTrack?.current_location &&
    typeof latestTrack.current_location.lat === 'number' &&
    typeof latestTrack.current_location.lng === 'number'
  ) {
    initialRunnerPos = {
      lat: latestTrack.current_location.lat,
      lng: latestTrack.current_location.lng,
    };
    initialUpdatedAt = latestTrack.timestamp ? new Date(latestTrack.timestamp).getTime() : null;
  }

  return (
    <div className="min-h-screen bg-er-bg text-er-text flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md flex justify-end mb-3">
        <ThemeToggle variant="segmented" />
      </div>

      <ErCard padding="lg" className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2 pb-4 border-b border-er-divider">
          <ErBadge status={mapErrandStatusToBadge(errand.status)} label="ERRANDRUN TRACKING" />
          <h1 className="text-xl font-bold text-er-text">Delivery for {guest.name}</h1>
          <p className="text-sm text-er-muted">
            Status: <span className="text-er-text font-semibold capitalize">{errand.status.replace('_', ' ')}</span>
          </p>
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Package className="w-5 h-5 text-er-muted shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs text-er-muted uppercase tracking-wider font-semibold">Item</p>
              <p className="font-semibold text-er-text break-words">{errand.title}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <User className="w-5 h-5 text-er-muted shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs text-er-muted uppercase tracking-wider font-semibold">Runner</p>
              <p className="font-semibold text-er-text break-words">{runnerName}</p>
            </div>
          </div>

          <div className="flex gap-3">
            <MapPin className="w-5 h-5 text-er-muted mt-0.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs text-er-muted uppercase tracking-wider font-semibold">Route</p>
              <p className="font-medium text-er-text break-words">{errand.pickup_location}</p>
              <p className="text-xs text-er-muted my-1">↓</p>
              <p className="font-medium text-er-text break-words">{errand.delivery_location}</p>
            </div>
          </div>
        </div>

        {errand.pickup_coordinates && errand.delivery_coordinates && (
          <GuestMapClient
            errandId={errand.id}
            pickup={errand.pickup_coordinates}
            dropoff={errand.delivery_coordinates}
            status={errand.status}
            initialRunnerPos={initialRunnerPos}
            initialUpdatedAt={initialUpdatedAt}
            pickupLabel={errand.pickup_location}
            dropoffLabel={errand.delivery_location}
          />
        )}

        <div className="pt-4 border-t border-er-divider text-center text-xs text-er-muted">
          Powered by ERRANDRUN Campus Deliveries
        </div>
      </ErCard>
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="min-h-screen bg-er-bg text-er-text flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm flex justify-end mb-3">
        <ThemeToggle variant="segmented" />
      </div>
      <ErCard padding="lg" className="w-full max-w-sm text-center py-8 space-y-3">
        <Clock className="w-12 h-12 text-er-muted mx-auto" aria-hidden="true" />
        <h2 className="text-lg font-bold text-er-text">Tracking Unavailable</h2>
        <p className="text-sm text-er-muted">{message}</p>
      </ErCard>
    </div>
  );
}
