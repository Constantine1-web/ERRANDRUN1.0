import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/serverAuth';

export async function GET(request: NextRequest) {
  const authCheck = await requireAuth(request);
  if (authCheck.response) return authCheck.response;

  const secret = process.env.PAYSTACK_SECRET_KEY || '';
  const pub = process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY || '';
  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, '') ||
    request.nextUrl?.origin ||
    'https://errandrun-1-0.vercel.app';

  const mode = secret.startsWith('sk_live_')
    ? 'live'
    : secret.startsWith('sk_test_')
    ? 'test'
    : secret
    ? 'invalid_format'
    : 'unconfigured';

  return NextResponse.json({
    success: true,
    configured: mode === 'live' || mode === 'test',
    mode,
    publicKeySet: pub.startsWith('pk_live_') || pub.startsWith('pk_test_'),
    webhookUrl: `${origin}/api/payments/webhook`,
    callbackUrl: `${origin}/dashboard/wallet`,
  });
}
