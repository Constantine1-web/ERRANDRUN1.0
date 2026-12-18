-- =====================================================================
-- Private Errand Receipt Photo Storage Migration
-- Apply in the Supabase SQL Editor. Safe to re-run (idempotent, non-destructive).
-- =====================================================================

BEGIN;

-- 1. Create private storage bucket for receipt / item proof photos
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'errand_receipts',
  'errand_receipts',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- 2. Storage RLS Policies (service role handles signed uploads/reads; participants can view)
DROP POLICY IF EXISTS "errand_receipts_participant_read" ON storage.objects;
CREATE POLICY "errand_receipts_participant_read"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'errand_receipts'
  AND (
    EXISTS (
      SELECT 1 FROM public.errands e
      WHERE e.id::text = (storage.foldername(name))[1]
        AND (e.requester_id = auth.uid() OR e.runner_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
);

COMMIT;
