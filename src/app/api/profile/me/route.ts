import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAuth } from '@/lib/serverAuth';
import { resolveSignedStorageUrl, VERIFICATION_BUCKET } from '@/lib/storageUrls';

export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireAuth(request);
    if (authCheck.response) return authCheck.response;

    const userId = authCheck.auth.user.id;

    const { data: profile, error } = await adminSupabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.warn('Profile fetch error:', error);
      return NextResponse.json({ success: false, error: 'Failed to load profile' }, { status: 500 });
    }

    let rawAvatar = profile?.avatar_url || null;

    // Backfill display seamlessly if an already-verified runner has a verification selfie
    if (!rawAvatar && profile?.role === 'runner' && profile?.verification_status === 'verified') {
      const { data: app } = await adminSupabase
        .from('runner_apps')
        .select('face_verification_url')
        .eq('user_id', userId)
        .eq('status', 'approved')
        .maybeSingle();
      if (app?.face_verification_url) {
        rawAvatar = app.face_verification_url;
      }
    }

    const avatarSignedUrl = await resolveSignedStorageUrl(VERIFICATION_BUCKET, rawAvatar, 3600);

    return NextResponse.json({
      success: true,
      profile: profile || null,
      avatarSignedUrl,
      email: authCheck.auth.user.email || '',
    });
  } catch (err) {
    console.warn('Profile GET exception:', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
