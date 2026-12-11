import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAuth } from '@/lib/serverAuth';
import { ResendProvider } from '@/lib/notifications/email';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function POST(request: NextRequest) {
  const authResult = await requireAuth(request);
  if (authResult.response) return authResult.response;

  const { user, profile } = authResult.auth;

  try {
    const body = await request.json();
    const subject = typeof body?.subject === 'string' ? body.subject.trim() : '';
    const message = typeof body?.message === 'string' ? body.message.trim() : '';

    if (subject.length < 3 || subject.length > 160) {
      return NextResponse.json(
        { success: false, error: 'Subject must be between 3 and 160 characters.' },
        { status: 400 },
      );
    }

    if (message.length < 5 || message.length > 3000) {
      return NextResponse.json(
        { success: false, error: 'Message must be between 5 and 3000 characters.' },
        { status: 400 },
      );
    }

    const { data: fullProfile } = await adminSupabase
      .from('profiles')
      .select('full_name, student_id, phone_number')
      .eq('id', user.id)
      .maybeSingle();

    const senderName = fullProfile?.full_name || profile?.full_name || 'UniUyo Student';
    const senderEmail = user.email || 'unknown@uniuyo.edu.ng';
    const senderMatric = fullProfile?.student_id || 'Not set';
    const senderPhone = fullProfile?.phone_number || 'Not set';

    const supportInbox =
      process.env.SUPPORT_EMAIL ||
      process.env.RESEND_FROM_EMAIL ||
      'support@errandrun.com';

    const emailProvider = new ResendProvider();

    const ticketResult = await emailProvider.send({
      to: supportInbox,
      subject: `[ErrandRun Support] ${subject}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #0C1A2B;">
          <h2 style="margin: 0 0 12px; color: #0C1A2B;">New Campus Support Request</h2>
          <p style="margin: 0 0 16px; color: #44515F; font-size: 14px;">
            <strong>From:</strong> ${escapeHtml(senderName)} (${escapeHtml(senderEmail)})<br/>
            <strong>Matric:</strong> ${escapeHtml(senderMatric)} · <strong>Phone:</strong> ${escapeHtml(senderPhone)}<br/>
            <strong>User ID:</strong> ${escapeHtml(user.id)}
          </p>
          <div style="background: #F3F5F4; border: 1px solid #BCC9C2; border-radius: 10px; padding: 16px; white-space: pre-wrap; font-size: 14px; line-height: 1.6;">
            ${escapeHtml(message)}
          </div>
        </div>
      `,
    });

    if (!ticketResult.success) {
      const notConfigured = ticketResult.error === 'Provider not configured';
      return NextResponse.json(
        {
          success: false,
          emailDispatched: false,
          error: notConfigured
            ? 'Email service (RESEND_API_KEY) is not configured yet on the server.'
            : 'Failed to deliver support email. Please try again shortly.',
          details: ticketResult.error,
        },
        { status: notConfigured ? 503 : 502 },
      );
    }

    // Best-effort confirmation receipt back to the student
    if (user.email) {
      await emailProvider
        .send({
          to: user.email,
          subject: `We received your message: ${subject}`,
          html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #0C1A2B;">
              <h2 style="margin: 0 0 12px;">Hi ${escapeHtml(senderName.split(' ')[0] || 'there')},</h2>
              <p style="color: #44515F; font-size: 14px; line-height: 1.6;">
                We received your support message regarding <strong>${escapeHtml(subject)}</strong>. Our UniUyo campus operations team will reply to this email shortly.
              </p>
              <p style="color: #44515F; font-size: 13px; margin-top: 20px;">
                For urgent disputes on an active errand, open <strong>Activity → View details → Report Issue</strong>.
              </p>
            </div>
          `,
        })
        .catch(() => {});
    }

    return NextResponse.json({
      success: true,
      emailDispatched: true,
      messageId: ticketResult.messageId || null,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Unexpected error sending support message' },
      { status: 500 },
    );
  }
}
