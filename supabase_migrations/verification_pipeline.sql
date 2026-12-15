-- =====================================================================
-- Student & Runner Verification Pipeline Migration
-- Apply in the Supabase SQL Editor. Safe to re-run (idempotent, non-destructive).
-- =====================================================================

BEGIN;

-- 1. Ensure verification expiry tracking & status options on public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS verification_expires_at TIMESTAMPTZ;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_verification_status_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_verification_status_check
  CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected', 'expired'));

-- 2. Ensure public.runner_apps supports both ID Card and Selfie proof paths
ALTER TABLE public.runner_apps
  ADD COLUMN IF NOT EXISTS face_verification_url TEXT;

ALTER TABLE public.runner_apps
  ALTER COLUMN availability_schedule SET DEFAULT '{}'::jsonb;

-- 3. Private Storage Bucket for Student ID & Selfie documents
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'verification_docs',
  'verification_docs',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- 4. Storage RLS Policies (users only access their own folder; admins can inspect all)
DROP POLICY IF EXISTS "verification_docs_user_upload" ON storage.objects;
CREATE POLICY "verification_docs_user_upload"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'verification_docs'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "verification_docs_user_read" ON storage.objects;
CREATE POLICY "verification_docs_user_read"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'verification_docs'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
);

COMMIT;
