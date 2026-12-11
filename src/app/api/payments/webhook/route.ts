import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase } from '@/lib/serverAuth';
import crypto from 'crypto';

export async function POST(request: NextRequest) {
  try {
    const paystackSecretKey = process.env.PAYSTACK_SECRET_KEY || '';
    if (!paystackSecretKey) {
      console.warn('PAYSTACK_SECRET_KEY is missing. Webhook rejected for security.');
      return NextResponse.json({ error: 'Gateway configuration error' }, { status: 500 });
    }

    const rawBody = await request.text();
    const signature = request.headers.get('x-paystack-signature');

    if (!signature) {
      return NextResponse.json({ error: 'Missing webhook signature' }, { status: 401 });
    }

    // 1. Verify HMAC-SHA512 signature in constant time
    const expectedSignature = crypto.createHmac('sha512', paystackSecretKey).update(rawBody).digest('hex');
    const signatureBuffer = Buffer.from(signature, 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');

    if (
      signatureBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
    ) {
      console.warn('Invalid Paystack webhook signature detected');
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const eventPayload = JSON.parse(rawBody);
    const eventType = eventPayload.event;
    const data = eventPayload.data;
    const providerReference = data?.reference;

    if (!providerReference) {
      return NextResponse.json({ received: true, note: 'Missing provider reference' });
    }

    // 2. Persist the provider event (Idempotency layer 1)
    const { error: insertError } = await adminSupabase.from('provider_events').insert({
      provider: 'PAYSTACK',
      event_type: eventType,
      provider_reference: providerReference,
      payload: eventPayload,
      status: 'PENDING',
    });

    if (insertError) {
      // 23505 is PostgreSQL unique violation (duplicate webhook)
      if (insertError.code === '23505') {
        return NextResponse.json({ received: true, note: 'Duplicate safely ignored' });
      }
      throw new Error(`Failed to insert provider event: ${insertError.message}`);
    }

    // 3. Dispatch to financial settlement atomically (shared claim lock with GET /api/payments)
    let processingStatus = 'PROCESSED';

    try {
      if (eventType === 'charge.success') {
        const amountKobo = parseInt(String(data.amount), 10);
        const feesKobo = data.fees ? parseInt(String(data.fees), 10) : 0;

        // Atomically claim the pending payment row so GET /api/payments cannot double-credit
        const { data: claimedPayment } = await adminSupabase
          .from('payments')
          .update({
            status: 'completed',
            completed_at: new Date().toISOString(),
          })
          .eq('reference', providerReference)
          .eq('status', 'pending')
          .select('id, user_id, errand_id, amount')
          .maybeSingle();

        if (claimedPayment && claimedPayment.user_id) {
          if (claimedPayment.errand_id) {
            await adminSupabase
              .from('errands')
              .update({ status: 'unassigned' })
              .eq('id', claimedPayment.errand_id);
          } else {
            const { error: rpcErr } = await adminSupabase.rpc('process_funding', {
              p_user_id: claimedPayment.user_id,
              p_amount_kobo: amountKobo,
              p_fee_kobo: feesKobo,
              p_provider_reference: providerReference,
            });

            if (rpcErr) {
              // Fallback if process_funding RPC is not present
              const amountNaira = Number(claimedPayment.amount || amountKobo / 100);
              const { data: wallet } = await adminSupabase
                .from('wallets')
                .select('id, balance')
                .eq('user_id', claimedPayment.user_id)
                .maybeSingle();

              if (wallet) {
                await adminSupabase
                  .from('wallets')
                  .update({ balance: Number(wallet.balance || 0) + amountNaira })
                  .eq('id', wallet.id);
              } else {
                await adminSupabase.from('wallets').insert({
                  user_id: claimedPayment.user_id,
                  balance: amountNaira,
                  total_earned: 0,
                  total_spent: 0,
                });
              }
            }
          }
        } else {
          // Check if already settled via GET /api/payments or fallback to Paystack metadata
          const { data: alreadyCompleted } = await adminSupabase
            .from('payments')
            .select('id')
            .eq('reference', providerReference)
            .eq('status', 'completed')
            .maybeSingle();

          const { data: txRow } = await adminSupabase
            .from('transactions')
            .select('id, user_id, status')
            .eq('reference', providerReference)
            .maybeSingle();

          const metaUserId = data?.metadata?.userId || data?.metadata?.user_id || txRow?.user_id;

          if (alreadyCompleted || txRow?.status === 'success') {
            processingStatus = 'PROCESSED';
          } else if (metaUserId) {
            let claimedViaTx = false;
            if (txRow?.status === 'pending') {
              const { data: updatedTx } = await adminSupabase
                .from('transactions')
                .update({ status: 'success', description: 'Paystack Wallet Top-up' })
                .eq('reference', providerReference)
                .eq('status', 'pending')
                .select('id')
                .maybeSingle();
              claimedViaTx = Boolean(updatedTx);
            } else {
              const { error: insErr } = await adminSupabase.from('transactions').insert({
                user_id: metaUserId,
                amount: amountKobo / 100,
                type: 'topup',
                status: 'success',
                reference: providerReference,
                description: 'Paystack Wallet Top-up',
                created_at: new Date().toISOString(),
              });
              claimedViaTx = !insErr;
            }

            if (claimedViaTx) {
              const { error: rpcErr } = await adminSupabase.rpc('process_funding', {
                p_user_id: metaUserId,
                p_amount_kobo: amountKobo,
                p_fee_kobo: feesKobo,
                p_provider_reference: providerReference,
              });
              if (rpcErr) {
                const amountNaira = amountKobo / 100;
                const { data: wallet } = await adminSupabase
                  .from('wallets')
                  .select('id, balance')
                  .eq('user_id', metaUserId)
                  .maybeSingle();
                if (wallet) {
                  await adminSupabase
                    .from('wallets')
                    .update({ balance: Number(wallet.balance || 0) + amountNaira })
                    .eq('id', wallet.id);
                } else {
                  await adminSupabase.from('wallets').insert({
                    user_id: metaUserId,
                    balance: amountNaira,
                    total_earned: 0,
                    total_spent: 0,
                  });
                }
              }
            }
            processingStatus = 'PROCESSED';
          } else {
            processingStatus = 'REQUIRES_REVIEW';
          }
        }
      } else if (eventType === 'transfer.success') {
        // Runner payout transfer settled
        processingStatus = 'PROCESSED';
      } else {
        processingStatus = 'IGNORED';
      }
    } catch (opErr: any) {
      processingStatus = 'FAILED';
      console.error('Financial operation failed:', opErr);
    }

    // 4. Update the event processing status
    await adminSupabase
      .from('provider_events')
      .update({ status: processingStatus, processed_at: new Date().toISOString() })
      .eq('provider_reference', providerReference)
      .eq('event_type', eventType);

    return NextResponse.json({ received: true });
  } catch (error: any) {
    console.error('Webhook processing exception:', error);
    return NextResponse.json({ received: false, error: 'Internal server error' }, { status: 500 });
  }
}
