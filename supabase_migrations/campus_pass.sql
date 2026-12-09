-- =====================================================================
-- Phase 3 (Chowdeck Roadmap): CampusPass Subscription (Chowpass Equivalent)
-- Requires: scratch/financial_ledger_migration.sql already applied.
-- Apply in the Supabase SQL Editor. Safe to re-run.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. Subscriptions Table
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES public.profiles(id) NOT NULL,
    plan_code VARCHAR(32) NOT NULL CHECK (plan_code IN ('monthly', 'semester')),
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'cancelled')),
    price_ngn NUMERIC(10, 2) NOT NULL CHECK (price_ngn > 0),
    starts_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    auto_renew BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_status
    ON public.subscriptions (user_id, status, expires_at DESC);

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own subscriptions" ON public.subscriptions;
CREATE POLICY "Users can view own subscriptions"
    ON public.subscriptions FOR SELECT
    USING (auth.uid() = user_id);

-- ---------------------------------------------------------------------
-- 2. RPC: ATOMIC CAMPUSPASS SUBSCRIPTION
--    Student Wallet (20000) -> Platform Revenue (40000)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION subscribe_campus_pass(
    p_user_id UUID,
    p_plan_code VARCHAR,
    p_price_kobo BIGINT,
    p_duration_days INT,
    p_idempotency_key VARCHAR
) RETURNS JSONB AS $$
DECLARE
    v_wallet_balance BIGINT;
    v_op_id UUID;
    v_journal_id UUID;
    v_sub_id UUID;
    v_student_acct UUID;
    v_revenue_acct UUID;
    v_expires_at TIMESTAMP WITH TIME ZONE;
BEGIN
    IF p_price_kobo <= 0 OR p_duration_days <= 0 THEN
        RAISE EXCEPTION 'Invalid subscription price or duration';
    END IF;

    -- 1. Lock Wallet
    SELECT ROUND(balance * 100)::BIGINT INTO v_wallet_balance
      FROM public.wallets WHERE user_id = p_user_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Wallet not found'; END IF;
    IF v_wallet_balance < p_price_kobo THEN
        RAISE EXCEPTION 'Insufficient funds: Required % kobo, Available % kobo', p_price_kobo, v_wallet_balance;
    END IF;

    SELECT id INTO v_student_acct FROM public.accounts WHERE code = '20000';
    SELECT id INTO v_revenue_acct FROM public.accounts WHERE code = '40000';

    -- 2. Record Financial Operation & Balanced Journal
    INSERT INTO public.financial_operations (operation_type, idempotency_key, status, amount_kobo, user_id, completed_at)
    VALUES ('SETTLEMENT', 'campus_pass_' || p_idempotency_key, 'COMPLETED', p_price_kobo, p_user_id, NOW())
    RETURNING id INTO v_op_id;

    INSERT INTO public.journal_entries (operation_id, description, status)
    VALUES (v_op_id, 'CampusPass subscription (' || p_plan_code || ') for ' || p_user_id, 'DRAFT')
    RETURNING id INTO v_journal_id;

    INSERT INTO public.ledger_entries (journal_id, account_id, amount_kobo, entry_type) VALUES
        (v_journal_id, v_student_acct, p_price_kobo, 'DEBIT'),
        (v_journal_id, v_revenue_acct, p_price_kobo, 'CREDIT');

    UPDATE public.journal_entries SET status = 'POSTED' WHERE id = v_journal_id;

    -- 3. Update Wallet Projection
    UPDATE public.wallets
       SET balance = balance - (p_price_kobo / 100.0),
           total_spent = COALESCE(total_spent, 0) + (p_price_kobo / 100.0),
           last_updated = NOW()
     WHERE user_id = p_user_id;

    -- 4. Expire any existing active pass & create new active pass
    UPDATE public.subscriptions
       SET status = 'expired', updated_at = NOW()
     WHERE user_id = p_user_id AND status = 'active';

    v_expires_at := NOW() + (p_duration_days || ' days')::INTERVAL;

    INSERT INTO public.subscriptions (user_id, plan_code, status, price_ngn, starts_at, expires_at)
    VALUES (p_user_id, p_plan_code, 'active', p_price_kobo / 100.0, NOW(), v_expires_at)
    RETURNING id INTO v_sub_id;

    -- 5. Outbox Notification
    INSERT INTO public.notification_outbox (event_type, aggregate_type, aggregate_id, recipient_user_id, event_payload, idempotency_key)
    VALUES ('CAMPUS_PASS_ACTIVATED', 'financial_operation', v_op_id, p_user_id,
            jsonb_build_object('plan_code', p_plan_code, 'expires_at', v_expires_at, 'price_kobo', p_price_kobo),
            'outbox_campus_pass_' || p_idempotency_key);

    RETURN jsonb_build_object(
        'success', true,
        'operation_id', v_op_id,
        'subscription_id', v_sub_id,
        'expires_at', v_expires_at
    );
END;
$$ LANGUAGE plpgsql;

COMMIT;
