import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireVerifiedStudent } from '@/lib/serverAuth';
import { CAMPUS_PASS_PLANS } from '@/utils/pricing';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';
import { z } from 'zod';

const SubscribeSchema = z.object({
  planCode: z.enum(['monthly', 'semester']),
});

export async function GET(req: NextRequest) {
  try {
    const authCheck = await requireVerifiedStudent(req);
    if (authCheck.response) return authCheck.response;

    const userId = authCheck.auth.user.id;
    const nowIso = new Date().toISOString();

    const { data: activePass } = await adminSupabase
      .from('subscriptions')
      .select('id, plan_code, status, price_ngn, starts_at, expires_at')
      .eq('user_id', userId)
      .eq('status', 'active')
      .gt('expires_at', nowIso)
      .order('expires_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    return NextResponse.json({
      success: true,
      activePass: activePass || null,
      plans: Object.values(CAMPUS_PASS_PLANS),
    });
  } catch (error: any) {
    console.warn('CampusPass GET error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authCheck = await requireVerifiedStudent(req);
    if (authCheck.response) return authCheck.response;

    const userId = authCheck.auth.user.id;
    const ip = getClientIp(req);
    const rate = checkRateLimit(`campus-pass:${userId || ip}`, 5, 10 * 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    const body = await req.json();
    const parseResult = SubscribeSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid plan selected', details: parseResult.error.errors },
        { status: 400 }
      );
    }

    const plan = CAMPUS_PASS_PLANS[parseResult.data.planCode];
    const idempotencyKey = crypto.randomUUID();

    const { data: rpcData, error: rpcError } = await adminSupabase.rpc('subscribe_campus_pass', {
      p_user_id: userId,
      p_plan_code: plan.code,
      p_price_kobo: Math.round(plan.priceNgn * 100),
      p_duration_days: plan.durationDays,
      p_idempotency_key: idempotencyKey,
    });

    if (rpcError) {
      const insufficient = rpcError.message?.includes('Insufficient');
      return NextResponse.json(
        { success: false, error: insufficient ? 'Insufficient wallet balance for CampusPass' : rpcError.message },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      subscriptionId: rpcData.subscription_id,
      expiresAt: rpcData.expires_at,
      plan,
    });
  } catch (error: any) {
    console.warn('CampusPass POST error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
