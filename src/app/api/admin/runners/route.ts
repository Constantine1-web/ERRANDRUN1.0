import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAdmin } from '@/lib/serverAuth';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';

const BUCKET_NAME = 'verification_docs';

async function resolveDocumentUrl(rawPath?: string | null): Promise<string | null> {
  if (!rawPath) return null;
  if (rawPath.startsWith('http://') || rawPath.startsWith('https://')) {
    return rawPath;
  }
  const { data, error } = await adminSupabase.storage
    .from(BUCKET_NAME)
    .createSignedUrl(rawPath, 300);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireAdmin(request);
    if (authCheck.response) return authCheck.response;

    const ip = getClientIp(request);
    const rate = checkRateLimit(`admin-runners:${ip}`, 60, 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');

    const baseColumns = `
      id,
      user_id,
      reg_number,
      campus_record_checked,
      transport_method,
      availability_schedule,
      document_proof_url,
      status,
      admin_notes,
      created_at,
      updated_at,
      profiles:user_id (
        id,
        full_name,
        student_id,
        phone_number,
        role,
        verification_status,
        avatar_url
      )
    `;

    let query = adminSupabase
      .from('runner_apps')
      .select(`face_verification_url, ${baseColumns}`)
      .order('created_at', { ascending: false });

    if (status && status !== 'all') {
      query = query.eq('status', status);
    }

    let { data, error } = await query;

    // Fallback if face_verification_url column has not yet been migrated
    if (error && error.code === '42703') {
      let legacyQuery = adminSupabase
        .from('runner_apps')
        .select(baseColumns)
        .order('created_at', { ascending: false });
      if (status && status !== 'all') {
        legacyQuery = legacyQuery.eq('status', status);
      }
      const legacyRes = await legacyQuery;
      data = legacyRes.data as any;
      error = legacyRes.error;
    }

    if (error) {
      console.warn('Error fetching runner apps:', error);
      return NextResponse.json(
        { success: false, error: 'Failed to fetch runner applications' },
        { status: 500 },
      );
    }

    const enriched = await Promise.all(
      (data || []).map(async (row: any) => {
        const [idSignedUrl, selfieSignedUrl] = await Promise.all([
          resolveDocumentUrl(row.document_proof_url),
          resolveDocumentUrl(row.face_verification_url),
        ]);
        return {
          ...row,
          idSignedUrl,
          selfieSignedUrl,
        };
      }),
    );

    return NextResponse.json({ success: true, data: enriched });
  } catch (error: any) {
    console.warn('Admin runner apps error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireAdmin(request);
    if (authCheck.response) return authCheck.response;

    const body = await request.json();
    const { applicationId, action, notes } = body;

    if (!applicationId || typeof applicationId !== 'string' || !action) {
      return NextResponse.json(
        { success: false, error: 'Missing applicationId or action' },
        { status: 400 },
      );
    }

    if (!['approve', 'deny'].includes(action)) {
      return NextResponse.json(
        { success: false, error: 'Action must be approve or deny' },
        { status: 400 },
      );
    }

    const cleanNotes = typeof notes === 'string' ? notes.trim().slice(0, 500) : '';
    if (action === 'deny' && cleanNotes.length < 5) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please enter a rejection reason (at least 5 characters) so the applicant knows what to fix.',
        },
        { status: 400 },
      );
    }

    // 1. Fetch the application to get user_id, reg_number & verification selfie
    let { data: app, error: fetchError } = await adminSupabase
      .from('runner_apps')
      .select('id, user_id, reg_number, status, face_verification_url')
      .eq('id', applicationId)
      .single();

    if (fetchError && fetchError.code === '42703') {
      const legacy = await adminSupabase
        .from('runner_apps')
        .select('id, user_id, reg_number, status')
        .eq('id', applicationId)
        .single();
      app = legacy.data ? { ...legacy.data, face_verification_url: null } : null;
      fetchError = legacy.error;
    }

    if (fetchError || !app) {
      return NextResponse.json({ success: false, error: 'Application not found' }, { status: 404 });
    }

    const newStatus = action === 'approve' ? 'approved' : 'denied';
    const now = new Date().toISOString();

    // 2. Update runner_apps record
    const { error: appUpdateError } = await adminSupabase
      .from('runner_apps')
      .update({
        status: newStatus,
        campus_record_checked: action === 'approve',
        admin_notes: cleanNotes || null,
        updated_at: now,
      })
      .eq('id', applicationId);

    if (appUpdateError) {
      console.warn('Failed to update runner application:', appUpdateError);
      return NextResponse.json(
        { success: false, error: 'Failed to update application' },
        { status: 500 },
      );
    }

    // 3. Update user profile role and verification status
    if (action === 'approve') {
      const oneYearFromNow = new Date();
      oneYearFromNow.setFullYear(oneYearFromNow.getFullYear() + 1);

      const profileUpdates: Record<string, any> = {
        role: 'runner',
        verification_status: 'verified',
        verification_expires_at: oneYearFromNow.toISOString(),
        ...(app.reg_number ? { student_id: app.reg_number } : {}),
        ...(app.face_verification_url ? { avatar_url: app.face_verification_url } : {}),
        updated_at: now,
      };

      let { error: profileError } = await adminSupabase
        .from('profiles')
        .update(profileUpdates)
        .eq('id', app.user_id);

      if (profileError && profileError.code === '42703') {
        const { verification_expires_at: _omit, ...fallbackUpdates } = profileUpdates;
        const fallback = await adminSupabase
          .from('profiles')
          .update(fallbackUpdates)
          .eq('id', app.user_id);
        profileError = fallback.error;
      }

      if (profileError) {
        console.warn('Failed to elevate profile role to runner:', profileError);
        return NextResponse.json(
          { success: false, error: 'Failed to update user profile' },
          { status: 500 },
        );
      }

      // Immediate in-app notification + queued transactional email
      await adminSupabase.from('notifications').insert({
        recipient_user_id: app.user_id,
        event_type: 'ACCOUNT_VERIFIED',
        priority: 'IMPORTANT',
        title: 'Student ID & Runner Status Verified',
        body: 'Your UniUyo student ID was approved! Switch to Runner mode to start accepting campus errands.',
        related_entity_type: 'runner_app',
        related_entity_id: app.id,
      });

      await adminSupabase.from('notification_outbox').insert({
        event_type: 'ACCOUNT_VERIFIED',
        aggregate_type: 'runner_app',
        aggregate_id: app.id,
        recipient_user_id: app.user_id,
        event_payload: { student_id: app.reg_number },
        idempotency_key: `verify_approve_${app.id}_${tsKey(now)}`,
      });
    } else {
      await adminSupabase
        .from('profiles')
        .update({
          verification_status: 'rejected',
          updated_at: now,
        })
        .eq('id', app.user_id);

      await adminSupabase.from('notifications').insert({
        recipient_user_id: app.user_id,
        event_type: 'VERIFICATION_REJECTED',
        priority: 'IMPORTANT',
        title: 'Verification Needs Attention',
        body: `Your verification was not approved: ${cleanNotes}. Visit Verify Student ID to re-submit.`,
        related_entity_type: 'runner_app',
        related_entity_id: app.id,
      });

      await adminSupabase.from('notification_outbox').insert({
        event_type: 'VERIFICATION_REJECTED',
        aggregate_type: 'runner_app',
        aggregate_id: app.id,
        recipient_user_id: app.user_id,
        event_payload: { student_id: app.reg_number, reason: cleanNotes },
        idempotency_key: `verify_deny_${app.id}_${tsKey(now)}`,
      });
    }

    return NextResponse.json({
      success: true,
      message: `Runner application ${newStatus} successfully`,
    });
  } catch (error: any) {
    console.warn('Admin runner action error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

function tsKey(iso: string): string {
  return iso.replace(/[^0-9]/g, '').slice(0, 14);
}
