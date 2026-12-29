import { adminSupabase } from '@/lib/serverAuth';
import { AppEvent, BaseEventPayload } from '@/lib/notifications/vocabulary';
import { renderTemplate } from '@/lib/notifications/templates';
import { ResendProvider } from '@/lib/notifications/email';

const MAX_ATTEMPTS = 5;

async function resolveUserEmail(userId: string): Promise<string | null> {
  const { data: profile } = await adminSupabase
    .from('profiles')
    .select('email')
    .eq('id', userId)
    .maybeSingle();
  if (profile?.email) return profile.email;

  // Fallback: profiles.email may be blank; auth.users is the source of truth
  try {
    const { data } = await adminSupabase.auth.admin.getUserById(userId);
    return data?.user?.email || null;
  } catch {
    return null;
  }
}

/**
 * Claims and delivers a batch of outbox events (in-app + email).
 * Shared by the cron route and by instant dispatch after key events.
 */
export async function processOutboxBatch(batchSize = 10) {
  const workerId = `worker-${Math.random().toString(36).substring(7)}`;
  const emailProvider = new ResendProvider();

  const { data: events, error: claimError } = await adminSupabase.rpc('claim_outbox_events', {
    batch_size: batchSize,
    worker_id: workerId,
    lease_interval: '5 minutes',
  });

  if (claimError) throw new Error(claimError.message || 'Failed to claim events');
  if (!events || events.length === 0) return { processed: 0, workerId };

  let processed = 0;

  for (const event of events) {
    try {
      const payload = event.event_payload as BaseEventPayload;
      const rendered = renderTemplate(event.event_type as AppEvent, payload);

      let recipientEmail: string | null = null;
      let preferences = { transactional_email_enabled: true, optional_email_enabled: true };

      if (event.recipient_user_id) {
        recipientEmail = await resolveUserEmail(event.recipient_user_id);
        const { data: prefs } = await adminSupabase
          .from('notification_preferences')
          .select('*')
          .eq('user_id', event.recipient_user_id)
          .maybeSingle();
        if (prefs) preferences = prefs;
      } else if (event.guest_recipient_id) {
        const { data: guest } = await adminSupabase
          .from('guest_recipients')
          .select('email')
          .eq('id', event.guest_recipient_id)
          .maybeSingle();
        if (guest) recipientEmail = guest.email;
      }

      const shouldSendEmail = rendered.isTransactional
        ? preferences.transactional_email_enabled
        : preferences.optional_email_enabled;

      if (event.recipient_user_id) {
        const { error: inAppError } = await adminSupabase.from('delivery_logs').insert({
          outbox_event_id: event.event_id,
          recipient_user_id: event.recipient_user_id,
          channel: 'IN_APP',
          status: 'DELIVERED',
        });
        if (!inAppError) {
          await adminSupabase.from('notifications').insert({
            recipient_user_id: event.recipient_user_id,
            event_type: event.event_type,
            priority: rendered.priority,
            title: rendered.title,
            body: rendered.bodyText,
            related_entity_type: event.aggregate_type,
            related_entity_id: event.aggregate_id,
          });
        }
      }

      if (recipientEmail && shouldSendEmail) {
        const { error: existingLogErr } = await adminSupabase.from('delivery_logs').insert({
          outbox_event_id: event.event_id,
          recipient_user_id: event.recipient_user_id,
          guest_recipient_id: event.guest_recipient_id,
          channel: 'EMAIL',
          status: 'PROCESSING',
        });

        if (!existingLogErr) {
          const sendResult = await emailProvider.send({
            to: recipientEmail,
            subject: rendered.title,
            html: rendered.html,
          });

          await adminSupabase
            .from('delivery_logs')
            .update({
              status: sendResult.success ? 'SENT' : 'FAILED',
              failure_reason: sendResult.success ? null : JSON.stringify(sendResult.error),
              provider_reference: sendResult.messageId || null,
            })
            .eq('outbox_event_id', event.event_id)
            .eq('channel', 'EMAIL');

          if (!sendResult.success) throw new Error('Email provider failed');
        }
      } else if (recipientEmail && !shouldSendEmail) {
        await adminSupabase.from('delivery_logs').insert({
          outbox_event_id: event.event_id,
          recipient_user_id: event.recipient_user_id,
          guest_recipient_id: event.guest_recipient_id,
          channel: 'EMAIL',
          status: 'SKIPPED',
          failure_reason: 'User preferences disabled this channel',
        });
      }

      await adminSupabase
        .from('notification_outbox')
        .update({ status: 'COMPLETED', processed_at: new Date().toISOString(), locked_by: null })
        .eq('event_id', event.event_id);

      processed++;
    } catch (err: any) {
      const attempts = event.attempts;
      const nextStatus = attempts >= MAX_ATTEMPTS ? 'DEAD_LETTER' : 'RETRYING';
      const nextRetryAt = new Date(Date.now() + Math.pow(2, attempts - 1) * 60000).toISOString();
      await adminSupabase
        .from('notification_outbox')
        .update({
          status: nextStatus,
          last_error: err?.message || 'Unknown processing error',
          next_retry_at: nextStatus === 'RETRYING' ? nextRetryAt : null,
          locked_by: null,
        })
        .eq('event_id', event.event_id);
    }
  }

  return { processed, workerId };
}

/** Best-effort instant delivery; never throws, so it can't break the caller's request. */
export async function dispatchOutboxNow() {
  try {
    await processOutboxBatch(10);
  } catch (err) {
    console.warn('Instant outbox dispatch warning (cron will retry):', err);
  }
}
