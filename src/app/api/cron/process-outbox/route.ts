import { NextRequest, NextResponse } from 'next/server';
import { processOutboxBatch } from '@/lib/notifications/processOutbox';

function isAuthorized(request: NextRequest): boolean {
  const authHeader = request.headers.get('Authorization');
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) return true;
  if (process.env.NODE_ENV === 'development') return true;
  return false;
}

export async function GET(request: NextRequest) {
  return POST(request);
}

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized outbox processor invocation' }, { status: 401 });
  }
  try {
    const result = await processOutboxBatch(10);
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    console.error('Fatal outbox processor error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
