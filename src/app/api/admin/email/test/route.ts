import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/serverAuth';
import { ResendProvider } from '@/lib/notifications/email';

export async function POST(request: NextRequest) {
  const authResult = await requireAdmin(request);
  if (authResult.response) return authResult.response;

  try {
    const body = await request.json().catch(() => ({}));
    const to =
      typeof body?.to === 'string' && body.to.includes('@')
        ? body.to.trim()
        : authResult.auth.user.email || '';

    if (!to) {
      return NextResponse.json(
        { success: false, error: 'A valid recipient email address is required.' },
        { status: 400 },
      );
    }

    const emailProvider = new ResendProvider();
    const result = await emailProvider.send({
      to,
      subject: 'ErrandRun Email Delivery Test',
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0C1A2B;">
          <h2 style="margin: 0 0 10px;">ErrandRun Email System Verified</h2>
          <p style="color: #44515F; font-size: 14px; line-height: 1.6;">
            This test email confirms that your <strong>RESEND_API_KEY</strong> and <strong>RESEND_FROM_EMAIL</strong> are active and delivering mail from ErrandRun.
          </p>
          <p style="font-family: monospace; font-size: 12px; color: #44515F; margin-top: 16px;">
            Timestamp: ${new Date().toISOString()}
          </p>
        </div>
      `,
    });

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          configured: result.error !== 'Provider not configured',
          error:
            result.error === 'Provider not configured'
              ? 'RESEND_API_KEY is not set in Vercel Environment Variables.'
              : 'Resend rejected the test email.',
          details: result.error,
        },
        { status: result.error === 'Provider not configured' ? 503 : 502 },
      );
    }

    return NextResponse.json({
      success: true,
      configured: true,
      to,
      messageId: result.messageId || null,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Test email failed' },
      { status: 500 },
    );
  }
}
