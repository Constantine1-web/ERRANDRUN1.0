import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAuth } from '@/lib/serverAuth';

export type VerificationUiState =
  | 'unverified'
  | 'pending_review'
  | 'rejected'
  | 'verified'
  | 'expired';

export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireAuth(request);
    if (authCheck.response) return authCheck.response;

    const userId = authCheck.auth.user.id;

    let { data: profile, error: profileError } = await adminSupabase
      .from('profiles')
      .select('id, full_name, student_id, role, verification_status, verification_expires_at')
      .eq('id', userId)
      .maybeSingle();

    if (profileError && profileError.code === '42703') {
      const fallback = await adminSupabase
        .from('profiles')
        .select('id, full_name, student_id, role, verification_status')
        .eq('id', userId)
        .maybeSingle();
      profile = fallback.data
        ? { ...fallback.data, verification_expires_at: null }
        : null;
    }

    const { data: app } = await adminSupabase
      .from('runner_apps')
      .select('id, reg_number, transport_method, status, admin_notes, created_at, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    const verificationStatus = profile?.verification_status || 'unverified';
    let state: VerificationUiState = 'unverified';

    if (verificationStatus === 'verified') {
      state = 'verified';
    } else if (verificationStatus === 'expired') {
      state = 'expired';
    } else if (app?.status === 'denied' || verificationStatus === 'rejected') {
      state = 'rejected';
    } else if (app && app.status === 'pending') {
      state = 'pending_review';
    } else {
      state = 'unverified';
    }

    return NextResponse.json({
      success: true,
      state,
      profile: {
        studentId: profile?.student_id || '',
        role: profile?.role || 'user',
        verificationStatus,
        verificationExpiresAt: profile?.verification_expires_at || null,
      },
      application: app || null,
    });
  } catch (err) {
    console.warn('Verification status error:', err);
    return NextResponse.json({ success: false, error: 'Failed to load verification status' }, { status: 500 });
  }
}
