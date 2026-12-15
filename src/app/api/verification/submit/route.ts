import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireAuth } from '@/lib/serverAuth';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';

const BUCKET_NAME = 'verification_docs';
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const VALID_TRANSPORT = new Set(['foot', 'bicycle', 'shuttle', 'motorcycle']);
const MATRIC_REGEX = /^\d{2}\/([A-Z]{2,5}\/)+\d{3,4}$/;

function fileExtension(file: File): string {
  const nameExt = file.name?.split('.').pop()?.toLowerCase();
  if (nameExt && ['jpg', 'jpeg', 'png', 'webp'].includes(nameExt)) {
    return nameExt;
  }
  if (file.type === 'image/png') return 'png';
  if (file.type === 'image/webp') return 'webp';
  return 'jpg';
}

async function ensurePrivateBucket() {
  const { data: existing } = await adminSupabase.storage.getBucket(BUCKET_NAME);
  if (existing) return;

  await adminSupabase.storage.createBucket(BUCKET_NAME, {
    public: false,
    fileSizeLimit: MAX_FILE_BYTES,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  });
}

export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireAuth(request);
    if (authCheck.response) return authCheck.response;

    const user = authCheck.auth.user;
    const ip = getClientIp(request);
    const rate = checkRateLimit(`verify-submit:${user.id || ip}`, 10, 60 * 1000);
    if (!rate.allowed) return rateLimitExceededResponse(rate.resetTime);

    const formData = await request.formData();
    const rawMatric = String(formData.get('matricNumber') || '').trim().toUpperCase();
    const rawTransport = String(formData.get('transportMethod') || 'foot').trim().toLowerCase();
    const idCard = formData.get('idCard');
    const selfie = formData.get('selfie');

    if (!MATRIC_REGEX.test(rawMatric)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Enter a valid Matric / Reg Number (e.g. 20/ENG/123 or 21/MS/CO/123).',
        },
        { status: 400 },
      );
    }

    const transportMethod = VALID_TRANSPORT.has(rawTransport) ? rawTransport : 'foot';

    if (!(idCard instanceof File) || idCard.size === 0) {
      return NextResponse.json(
        { success: false, error: 'Please attach a clear photo of your Student ID card.' },
        { status: 400 },
      );
    }

    if (!(selfie instanceof File) || selfie.size === 0) {
      return NextResponse.json(
        { success: false, error: 'Please attach a clear selfie holding your Student ID.' },
        { status: 400 },
      );
    }

    for (const [label, file] of [
      ['Student ID card', idCard],
      ['Selfie holding ID', selfie],
    ] as const) {
      if (!ALLOWED_MIME.has(file.type.toLowerCase())) {
        return NextResponse.json(
          { success: false, error: `${label} must be a JPEG, PNG, or WebP image.` },
          { status: 400 },
        );
      }
      if (file.size > MAX_FILE_BYTES) {
        return NextResponse.json(
          { success: false, error: `${label} must be 5 MB or smaller.` },
          { status: 400 },
        );
      }
    }

    // Prevent claiming another student's Matric Number
    const { data: duplicate } = await adminSupabase
      .from('profiles')
      .select('id')
      .eq('student_id', rawMatric)
      .neq('id', user.id)
      .maybeSingle();

    if (duplicate) {
      return NextResponse.json(
        {
          success: false,
          error: 'This Matric / Reg Number is already registered to another account.',
        },
        { status: 409 },
      );
    }

    await ensurePrivateBucket();

    const ts = Date.now();
    const idPath = `${user.id}/id-${ts}.${fileExtension(idCard)}`;
    const selfiePath = `${user.id}/selfie-${ts}.${fileExtension(selfie)}`;

    const [idBuf, selfieBuf] = await Promise.all([
      idCard.arrayBuffer().then((b) => Buffer.from(b)),
      selfie.arrayBuffer().then((b) => Buffer.from(b)),
    ]);

    const { error: idUploadErr } = await adminSupabase.storage
      .from(BUCKET_NAME)
      .upload(idPath, idBuf, {
        contentType: idCard.type || 'image/jpeg',
        upsert: true,
      });

    if (idUploadErr) {
      console.warn('Student ID upload failed:', idUploadErr);
      return NextResponse.json(
        { success: false, error: 'Could not store your Student ID card. Please try again.' },
        { status: 500 },
      );
    }

    const { error: selfieUploadErr } = await adminSupabase.storage
      .from(BUCKET_NAME)
      .upload(selfiePath, selfieBuf, {
        contentType: selfie.type || 'image/jpeg',
        upsert: true,
      });

    if (selfieUploadErr) {
      console.warn('Selfie upload failed:', selfieUploadErr);
      return NextResponse.json(
        { success: false, error: 'Could not store your verification selfie. Please try again.' },
        { status: 500 },
      );
    }

    const now = new Date().toISOString();
    const meta = (user.user_metadata || {}) as Record<string, any>;

    // Ensure profile exists & update student_id + verification_status
    const { error: profileUpsertErr } = await adminSupabase
      .from('profiles')
      .upsert(
        {
          id: user.id,
          full_name:
            authCheck.auth.profile?.full_name ||
            meta.full_name ||
            meta.name ||
            user.email?.split('@')[0] ||
            'Student',
          student_id: rawMatric,
          phone_number: meta.phone_number || 'Not provided',
          role: authCheck.auth.profile?.role || 'user',
          verification_status: 'pending',
          updated_at: now,
        },
        { onConflict: 'id' },
      );

    if (profileUpsertErr) {
      console.warn('Profile verification update failed:', profileUpsertErr);
      return NextResponse.json(
        { success: false, error: 'Failed to update profile verification state.' },
        { status: 500 },
      );
    }

    // Upsert runner_apps with both document paths (gracefully handling pre-migration DBs)
    const appPayload = {
      user_id: user.id,
      reg_number: rawMatric,
      campus_record_checked: false,
      transport_method: transportMethod,
      availability_schedule: {},
      document_proof_url: idPath,
      face_verification_url: selfiePath,
      status: 'pending',
      admin_notes: null,
      updated_at: now,
    };

    let { data: application, error: appErr } = await adminSupabase
      .from('runner_apps')
      .upsert(appPayload, { onConflict: 'user_id' })
      .select('id, reg_number, transport_method, status, admin_notes, created_at, updated_at')
      .single();

    if (appErr && appErr.code === '42703') {
      const { face_verification_url: _omitted, ...legacyPayload } = appPayload;
      const fallbackRes = await adminSupabase
        .from('runner_apps')
        .upsert(legacyPayload, { onConflict: 'user_id' })
        .select('id, reg_number, transport_method, status, admin_notes, created_at, updated_at')
        .single();
      application = fallbackRes.data;
      appErr = fallbackRes.error;
    }

    if (appErr) {
      console.warn('Runner application upsert failed:', appErr);
      return NextResponse.json(
        { success: false, error: 'Failed to save verification application.' },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Verification submitted for review',
      application,
    });
  } catch (err: any) {
    console.warn('Verification submit exception:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Verification submission failed' },
      { status: 500 },
    );
  }
}
