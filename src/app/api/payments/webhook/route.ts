import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase } from '@/lib/serverAuth';
import { settlePaystackFunding } from '@/lib/paystackSettlement';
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

    // 2. Persist provider event (best-effort idempotency log)
    const { error: insertError } = await adminSupabase.from('provider_events').insert({
      provider: 'PAYSTACK',
      event_type: eventType,
      provider_reference: providerReference,
      payload: eventPayload,
      status: 'PENDING',
    });

    if (insertError?.code === '23505') {
      return NextResponse.json({ received: true, note: 'Duplicate safely ignored' });
    }

    // 3. Settle charge.success idempotently
    let processingStatus = 'PROCESSED';

    try {
      if (eventType === 'charge.success') {
        const amountKobo = parseInt(String(data.amount), 10);
        const feesKobo = data.fees ? parseInt(String(data.fees), 10) : 0;
        const customerEmail = data?.customer?.email || null;

        // Resolve userId from metadata -> payments -> transactions -> auth.users by email
        let userId: string | null = data?.metadata?.userId || data?.metadata?.user_id || null;

        if (!userId) {
          const { data: payRow } = await adminSupabase
            .from('payments')
            .select('user_id')
            .eq('reference', providerReference)
            .maybeSingle();
          if (payRow?.user_id) userId = payRow.user_id;
        }

        if (!userId) {
          const { data: txRow } = await adminSupabase
            .from('transactions')
            .select('user_id')
            .eq('reference', providerReference)
            .maybeSingle();
          if (txRow?.user_id) userId = txRow.user_id;
        }

        if (!userId && customerEmail) {
          const { data: profByEmail } = await adminSupabase
            .from('profiles')
            .select('id')
            .ilike('email', String(customerEmail).trim())
            .maybeSingle();
          if (profByEmail?.id) {
            userId = profByEmail.id;
          } else {
            // Fallback across auth.users pages if profiles.email is blank
            const target = String(customerEmail).trim().toLowerCase();
            for (let page = 1; page <= 10 && !userId; page++) {
              const { data: authUsers } = await adminSupabase.auth.admin.listUsers({
                page,
                perPage: 1000,
              });
              const usersList = authUsers?.users || [];
              const match = usersList.find((u) => u.email?.toLowerCase() === target);
              if (match?.id) userId = match.id;
              if (usersList.length < 1000) break;
            }
          }
        }

        if (userId) {
          const settled = await settlePaystackFunding({
            userId,
            email: customerEmail,
            reference: providerReference,
            amountKobo,
            feesKobo,
            errandId: data?.metadata?.errandId || null,
          });
          if (settled.error) {
            processingStatus = 'FAILED';
            console.error('Webhook settlement error:', settled.error);
          }
        } else {
          processingStatus = 'REQUIRES_REVIEW';
        }
      } else if (eventType === 'transfer.success') {
        await adminSupabase
          .from('transactions')
          .update({ status: 'success' })
          .eq('reference', providerReference)
          .eq('type', 'withdrawal');
        processingStatus = 'PROCESSED';
      } else if (eventType === 'transfer.failed' || eventType === 'transfer.reversed') {
        const failureReason = data?.reason || data?.message || eventType;
        await adminSupabase
          .from('transactions')
          .update({
            status: 'failed',
            description: `Paystack ${eventType}: ${String(failureReason).slice(0, 200)}`,
          })
          .eq('reference', providerReference)
          .eq('type', 'withdrawal');

        await adminSupabase
          .from('financial_incidents')
          .insert({
            severity: 'HIGH',
            incident_type: eventType === 'transfer.reversed' ? 'TRANSFER_REVERSED' : 'TRANSFER_FAILED',
            expected_amount: Number(data?.amount || 0),
            resolution_notes: `Ref ${providerReference}: ${String(failureReason).slice(0, 300)}`,
          })
          .then(() => {});
        processingStatus = 'PROCESSED';
      } else {
        processingStatus = 'IGNORED';
      }
    } catch (opErr: any) {
      processingStatus = 'FAILED';
      console.error('Webhook processing error:', opErr);
    }

    await adminSupabase
      .from('provider_events')
      .update({ status: processingStatus, processed_at: new Date().toISOString() })
      .eq('provider_reference', providerReference)
      .eq('event_type', eventType)
      .then(() => {});

    return NextResponse.json({ received: true, status: processingStatus });
  } catch (error: any) {
    console.error('Webhook processing exception:', error);
    return NextResponse.json({ received: false, error: 'Internal server error' }, { status: 500 });
  }
}
