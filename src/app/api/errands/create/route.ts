import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireVerifiedStudent } from '@/lib/serverAuth';
import { CreateErrandSchema } from '@/lib/validations';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';
import { calculatePricing, calculateDistance } from '@/utils/pricing';

export async function POST(req: NextRequest) {
  try {
    const authCheck = await requireVerifiedStudent(req);
    if (authCheck.response) return authCheck.response;

    const requesterId = authCheck.auth.user.id;

    // Rate limit: max 10 errand creations per minute per user
    const ip = getClientIp(req);
    const rate = checkRateLimit(`create-errand:${requesterId || ip}`, 10, 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    const body = await req.json();
    const parseResult = CreateErrandSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { success: false, error: 'Validation failed', details: parseResult.error.errors },
        { status: 400 }
      );
    }

    const {
      category,
      title,
      description,
      pickup_location,
      delivery_location,
      pickup_coordinates,
      delivery_coordinates,
      priority,
      has_queue,
      is_bulky,
      item_budget,
      notes,
    } = parseResult.data;

    // 1. Calculate distance server-side
    let distanceKm = 1.0;
    if (
      pickup_coordinates?.lat &&
      pickup_coordinates?.lng &&
      delivery_coordinates?.lat &&
      delivery_coordinates?.lng
    ) {
      distanceKm = calculateDistance(
        pickup_coordinates.lat,
        pickup_coordinates.lng,
        delivery_coordinates.lat,
        delivery_coordinates.lng
      );
    }

    // 2. Check active CampusPass subscription & compute authoritative pricing server-side
    const { data: activePass } = await adminSupabase
      .from('subscriptions')
      .select('id')
      .eq('user_id', requesterId)
      .eq('status', 'active')
      .gt('expires_at', new Date().toISOString())
      .limit(1)
      .maybeSingle();

    const hasCampusPass = Boolean(activePass);

    const authoritativePricing = calculatePricing(
      category,
      priority,
      distanceKm,
      has_queue,
      false,
      is_bulky,
      undefined,
      hasCampusPass
    );

    const totalFee = authoritativePricing.totalFee;
    const itemBudget = Math.round(Number(item_budget || 0) * 100) / 100;
    const totalEscrowHold = totalFee + itemBudget;

    // 3. Fast pre-check of wallet balance (UX only; the RPC re-checks under a row lock)
    const { data: wallet } = await adminSupabase
      .from('wallets')
      .select('balance')
      .eq('user_id', requesterId)
      .single();

    if (!wallet || Number(wallet.balance) < totalEscrowHold) {
      return NextResponse.json(
        {
          success: false,
          error: `Insufficient wallet balance. Required: ₦${totalEscrowHold.toLocaleString()} (Delivery ₦${totalFee.toLocaleString()}${itemBudget > 0 ? ` + Item Budget ₦${itemBudget.toLocaleString()}` : ''}), Available: ₦${Number(wallet?.balance || 0).toLocaleString()}`,
        },
        { status: 400 }
      );
    }

    // 4. Generate secure 4-digit delivery PIN (random between 1000 and 9999)
    const crypto = await import('crypto');
    const deliveryPin = crypto.randomInt(1000, 10000).toString();

    const errandPayload = {
      requester_id: requesterId,
      category,
      title,
      description: description || 'No additional notes provided.',
      pickup_location,
      delivery_location,
      pickup_coordinates: pickup_coordinates || null,
      delivery_coordinates: delivery_coordinates || null,
      base_fee: authoritativePricing.baseFee,
      distance_surcharge: authoritativePricing.distanceSurcharge,
      queue_complexity_fee: authoritativePricing.queueComplexityFee,
      weather_surge: authoritativePricing.weatherSurge,
      urgency_multiplier: authoritativePricing.urgencyMultiplier,
      total_fee: totalFee,
      platform_fee: authoritativePricing.platformFee,
      runner_amount: authoritativePricing.runnerAmount,
      ...(itemBudget > 0 ? { item_budget: itemBudget } : {}),
      priority,
      // Stays hidden from runners until reserve_errand_funds flips it to 'unassigned'
      // PIN is stored exclusively in server-only public.errand_pins until arrival.
      status: 'payment_pending',
      notes: notes || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data: errand, error: errandError } = await adminSupabase
      .from('errands')
      .insert([errandPayload])
      .select('id')
      .single();

    if (errandError || !errand) {
      console.warn('Errand insert error:', errandError);
      return NextResponse.json({ success: false, error: 'Failed to create errand' }, { status: 500 });
    }

    // Store verification PIN in RLS-locked server-only errand_pins table
    const { error: pinInsertError } = await adminSupabase
      .from('errand_pins')
      .insert({ errand_id: errand.id, pin_code: deliveryPin });

    if (pinInsertError) {
      await adminSupabase.from('errands').delete().eq('id', errand.id);
      console.warn('Failed to store verification PIN:', pinInsertError);
      return NextResponse.json(
        { success: false, error: 'Failed to initialize errand verification' },
        { status: 500 }
      );
    }

    // 5. Atomic escrow hold via Phase H ledger (Student Wallet 20000 -> Reserved 21000).
    //    Locks the wallet row, re-validates funds, posts a balanced journal and
    //    flips the errand to 'unassigned' in a single DB transaction.
    const { error: reserveError } = await adminSupabase.rpc('reserve_errand_funds', {
      p_errand_id: errand.id,
      p_user_id: requesterId,
      p_total_kobo: Math.round(totalEscrowHold * 100),
    });

    if (reserveError) {
      // Nothing was debited (RPC is all-or-nothing); remove the unfunded errand.
      await adminSupabase.from('errands').delete().eq('id', errand.id).eq('status', 'payment_pending');
      console.warn('Escrow reservation failed:', reserveError);
      const insufficient = reserveError.message?.includes('Insufficient');
      return NextResponse.json(
        { success: false, error: insufficient ? 'Insufficient wallet balance' : 'Failed to process escrow hold' },
        { status: insufficient ? 400 : 500 }
      );
    }

    // --- PHASE G: GUEST RECIPIENT HANDLING ---
    if (parseResult.data.guest_name) {
      const crypto = await import('crypto');
      const rawToken = crypto.randomBytes(24).toString('base64url');
      const hash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      const { error: guestError } = await adminSupabase.rpc('insert_guest_and_outbox', {
        p_errand_id: errand.id,
        p_name: parseResult.data.guest_name,
        p_email: parseResult.data.guest_email || null,
        p_phone: parseResult.data.guest_phone || null,
        p_raw_token: rawToken,
        p_hash: hash,
        p_expires_at: expiresAt
      });
      
      if (guestError) {
        console.error('Failed to create guest recipient or outbox event:', guestError);
      }
    }
    // -----------------------------------------

    // 6. Legacy activity feed entry (ledger is the source of truth)
    await adminSupabase.from('transactions').insert({
      user_id: requesterId,
      amount: totalEscrowHold,
      type: 'escrow_hold',
      status: 'success',
      reference: errand.id,
      description: itemBudget > 0
        ? `Escrow hold (Delivery ₦${totalFee.toLocaleString()} + Item Budget ₦${itemBudget.toLocaleString()}) for errand #${errand.id.slice(0, 8)}`
        : `Escrow hold for errand #${errand.id.slice(0, 8)}`,
      created_at: new Date().toISOString(),
    });

    return NextResponse.json({
      success: true,
      errandId: errand.id,
      totalFee,
      itemBudget,
      totalEscrowHold,
    });
  } catch (error: any) {
    console.warn('Errand creation exception:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
