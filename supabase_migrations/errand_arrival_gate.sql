-- =====================================================================
-- Arrival-Gated 4-Digit Escrow Verification Security Migration
-- Apply in the Supabase SQL Editor. Safe to re-run (idempotent).
-- =====================================================================

BEGIN;

-- 1. Extend errands.status CHECK constraint to allow 'arrived'
ALTER TABLE public.errands DROP CONSTRAINT IF EXISTS errands_status_check;
ALTER TABLE public.errands
  ADD CONSTRAINT errands_status_check
  CHECK (status IN ('payment_pending', 'unassigned', 'assigned', 'in_progress', 'arrived', 'completed', 'cancelled', 'disputed'));

-- 2. Add explicit arrival and PIN consumption timestamps
ALTER TABLE public.errands
  ADD COLUMN IF NOT EXISTS arrived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pin_used_at TIMESTAMPTZ;

-- 3. Dedicated server-only table for 4-digit verification PINs.
--    RLS is enabled with NO policies for anon/authenticated, so only
--    service_role (server API routes) can read or update PINs.
CREATE TABLE IF NOT EXISTS public.errand_pins (
  errand_id UUID PRIMARY KEY REFERENCES public.errands(id) ON DELETE CASCADE,
  pin_code TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revealed_at TIMESTAMPTZ,
  used_at TIMESTAMPTZ
);

ALTER TABLE public.errand_pins ENABLE ROW LEVEL SECURITY;

-- 4. If a legacy public.errands.delivery_pin column exists, backfill into errand_pins and scrub it
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'errands'
      AND column_name = 'delivery_pin'
  ) THEN
    INSERT INTO public.errand_pins (errand_id, pin_code, used_at)
    SELECT
      id,
      delivery_pin,
      CASE WHEN status = 'completed' THEN COALESCE(actual_completion_time, updated_at, NOW()) ELSE NULL END
    FROM public.errands
    WHERE delivery_pin IS NOT NULL
    ON CONFLICT (errand_id) DO NOTHING;

    UPDATE public.errands
    SET delivery_pin = NULL
    WHERE delivery_pin IS NOT NULL;
  END IF;
END $$;

COMMIT;
