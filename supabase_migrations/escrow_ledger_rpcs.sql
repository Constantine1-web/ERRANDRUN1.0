-- =====================================================================
-- Phase 1 (Chowdeck Roadmap): Atomic Escrow wired to the Phase H Ledger
-- Requires: scratch/financial_ledger_migration.sql already applied.
-- Apply in the Supabase SQL Editor. Safe to re-run (CREATE OR REPLACE).
--
-- Money units: ledger uses kobo (BIGINT); wallets.balance projection is Naira.
-- All projection updates divide by 100.0 to avoid integer truncation.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. RESERVE: Student Wallet (20000) -> Errand Reserved Funds (21000)
--    Also flips the errand from 'payment_pending' to 'unassigned' in the
--    same transaction, so runners never see an unfunded errand.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION reserve_errand_funds(
    p_errand_id UUID,
    p_user_id UUID,
    p_total_kobo BIGINT
) RETURNS JSONB AS $$
DECLARE
    v_wallet_balance BIGINT;
    v_errand RECORD;
    v_op_id UUID;
    v_journal_id UUID;
    v_student_acct UUID;
    v_reserved_acct UUID;
BEGIN
    IF p_total_kobo <= 0 THEN RAISE EXCEPTION 'Reservation amount must be positive'; END IF;

    SELECT id, requester_id, status INTO v_errand FROM public.errands WHERE id = p_errand_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Errand not found'; END IF;
    IF v_errand.requester_id <> p_user_id THEN RAISE EXCEPTION 'Errand does not belong to user'; END IF;
    IF v_errand.status <> 'payment_pending' THEN
        RAISE EXCEPTION 'Errand is not awaiting payment (status: %)', v_errand.status;
    END IF;

    SELECT ROUND(balance * 100)::BIGINT INTO v_wallet_balance
      FROM public.wallets WHERE user_id = p_user_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Wallet not found'; END IF;
    IF v_wallet_balance < p_total_kobo THEN
        RAISE EXCEPTION 'Insufficient funds: Required % kobo, Available % kobo', p_total_kobo, v_wallet_balance;
    END IF;

    SELECT id INTO v_student_acct FROM public.accounts WHERE code = '20000';
    SELECT id INTO v_reserved_acct FROM public.accounts WHERE code = '21000';

    INSERT INTO public.financial_operations (operation_type, idempotency_key, status, amount_kobo, user_id, errand_id, completed_at)
    VALUES ('RESERVATION', 'reserve_' || p_errand_id, 'COMPLETED', p_total_kobo, p_user_id, p_errand_id, NOW())
    RETURNING id INTO v_op_id;

    INSERT INTO public.journal_entries (operation_id, description, status)
    VALUES (v_op_id, 'Escrow hold for errand ' || p_errand_id, 'DRAFT')
    RETURNING id INTO v_journal_id;

    INSERT INTO public.ledger_entries (journal_id, account_id, amount_kobo, entry_type) VALUES
        (v_journal_id, v_student_acct, p_total_kobo, 'DEBIT'),
        (v_journal_id, v_reserved_acct, p_total_kobo, 'CREDIT');

    UPDATE public.journal_entries SET status = 'POSTED' WHERE id = v_journal_id;

    UPDATE public.wallets
       SET balance = balance - (p_total_kobo / 100.0),
           total_spent = COALESCE(total_spent, 0) + (p_total_kobo / 100.0),
           last_updated = NOW()
     WHERE user_id = p_user_id;

    UPDATE public.errands SET status = 'unassigned', updated_at = NOW() WHERE id = p_errand_id;

    RETURN jsonb_build_object('success', true, 'operation_id', v_op_id);
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------
-- 2. SETTLE: Reserved (21000) -> Runner Payable (22000) + Revenue (40000)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION settle_errand_funds(
    p_errand_id UUID,
    p_runner_id UUID,
    p_total_kobo BIGINT,
    p_runner_cut_kobo BIGINT,
    p_platform_fee_kobo BIGINT
) RETURNS JSONB AS $$
DECLARE
    v_op_id UUID;
    v_journal_id UUID;
    v_reserved_acct UUID;
    v_payable_acct UUID;
    v_revenue_acct UUID;
BEGIN
    IF (SELECT automated_payouts_paused FROM public.financial_settings WHERE id = 1) THEN
        RAISE EXCEPTION 'Automated payouts are currently paused.';
    END IF;
    IF p_total_kobo <= 0 OR p_runner_cut_kobo < 0 OR p_platform_fee_kobo < 0 THEN
        RAISE EXCEPTION 'Settlement amounts invalid';
    END IF;
    IF p_total_kobo <> (p_runner_cut_kobo + p_platform_fee_kobo) THEN
        RAISE EXCEPTION 'Settlement math invalid: % != % + %', p_total_kobo, p_runner_cut_kobo, p_platform_fee_kobo;
    END IF;

    SELECT id INTO v_reserved_acct FROM public.accounts WHERE code = '21000';
    SELECT id INTO v_payable_acct FROM public.accounts WHERE code = '22000';
    SELECT id INTO v_revenue_acct FROM public.accounts WHERE code = '40000';

    -- idempotency_key is UNIQUE: a second settlement for the same errand fails here
    INSERT INTO public.financial_operations (operation_type, idempotency_key, status, amount_kobo, user_id, errand_id, completed_at)
    VALUES ('SETTLEMENT', 'settle_' || p_errand_id, 'COMPLETED', p_total_kobo, p_runner_id, p_errand_id, NOW())
    RETURNING id INTO v_op_id;

    INSERT INTO public.journal_entries (operation_id, description, status)
    VALUES (v_op_id, 'Errand completion settlement ' || p_errand_id, 'DRAFT')
    RETURNING id INTO v_journal_id;

    INSERT INTO public.ledger_entries (journal_id, account_id, amount_kobo, entry_type)
    VALUES (v_journal_id, v_reserved_acct, p_total_kobo, 'DEBIT');
    IF p_runner_cut_kobo > 0 THEN
        INSERT INTO public.ledger_entries (journal_id, account_id, amount_kobo, entry_type)
        VALUES (v_journal_id, v_payable_acct, p_runner_cut_kobo, 'CREDIT');
    END IF;
    IF p_platform_fee_kobo > 0 THEN
        INSERT INTO public.ledger_entries (journal_id, account_id, amount_kobo, entry_type)
        VALUES (v_journal_id, v_revenue_acct, p_platform_fee_kobo, 'CREDIT');
    END IF;

    UPDATE public.journal_entries SET status = 'POSTED' WHERE id = v_journal_id;

    UPDATE public.wallets
       SET balance = balance + (p_runner_cut_kobo / 100.0),
           total_earned = COALESCE(total_earned, 0) + (p_runner_cut_kobo / 100.0),
           last_updated = NOW()
     WHERE user_id = p_runner_id;

    INSERT INTO public.notification_outbox (event_type, aggregate_type, aggregate_id, recipient_user_id, event_payload, idempotency_key)
    VALUES ('PAYOUT_CREDITED', 'financial_operation', v_op_id, p_runner_id,
            jsonb_build_object('amount_kobo', p_runner_cut_kobo, 'errand_id', p_errand_id),
            'outbox_settle_' || p_errand_id);

    RETURN jsonb_build_object('success', true, 'operation_id', v_op_id);
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------
-- 3. REFUND: Reserved (21000) -> Student Wallet (20000)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION refund_errand_funds(
    p_errand_id UUID,
    p_user_id UUID,
    p_refund_kobo BIGINT,
    p_reason TEXT
) RETURNS JSONB AS $$
DECLARE
    v_op_id UUID;
    v_journal_id UUID;
    v_reserved_acct UUID;
    v_student_acct UUID;
BEGIN
    IF (SELECT automated_refunds_paused FROM public.financial_settings WHERE id = 1) THEN
        RAISE EXCEPTION 'Automated refunds are currently paused.';
    END IF;
    IF p_refund_kobo <= 0 THEN RAISE EXCEPTION 'Refund amount must be positive'; END IF;

    SELECT id INTO v_reserved_acct FROM public.accounts WHERE code = '21000';
    SELECT id INTO v_student_acct FROM public.accounts WHERE code = '20000';

    INSERT INTO public.financial_operations (operation_type, idempotency_key, status, amount_kobo, user_id, errand_id, failure_reason, completed_at)
    VALUES ('REFUND', 'refund_' || p_errand_id, 'COMPLETED', p_refund_kobo, p_user_id, p_errand_id, p_reason, NOW())
    RETURNING id INTO v_op_id;

    INSERT INTO public.journal_entries (operation_id, description, status)
    VALUES (v_op_id, 'Escrow refund for errand ' || p_errand_id || ': ' || COALESCE(p_reason, ''), 'DRAFT')
    RETURNING id INTO v_journal_id;

    INSERT INTO public.ledger_entries (journal_id, account_id, amount_kobo, entry_type) VALUES
        (v_journal_id, v_reserved_acct, p_refund_kobo, 'DEBIT'),
        (v_journal_id, v_student_acct, p_refund_kobo, 'CREDIT');

    UPDATE public.journal_entries SET status = 'POSTED' WHERE id = v_journal_id;

    UPDATE public.wallets
       SET balance = balance + (p_refund_kobo / 100.0),
           total_spent = GREATEST(0, COALESCE(total_spent, 0) - (p_refund_kobo / 100.0)),
           last_updated = NOW()
     WHERE user_id = p_user_id;

    INSERT INTO public.notification_outbox (event_type, aggregate_type, aggregate_id, recipient_user_id, event_payload, idempotency_key)
    VALUES ('ERRAND_REFUNDED', 'financial_operation', v_op_id, p_user_id,
            jsonb_build_object('amount_kobo', p_refund_kobo, 'errand_id', p_errand_id),
            'outbox_refund_' || p_errand_id);

    RETURN jsonb_build_object('success', true, 'operation_id', v_op_id);
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------
-- 4. DISPUTE SPLIT: Reserved (21000) -> Student (20000) + Runner (22000)
--    + Revenue (40000), in ONE balanced journal.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION resolve_dispute_escrow(
    p_errand_id UUID,
    p_requester_id UUID,
    p_runner_id UUID,
    p_requester_refund_kobo BIGINT,
    p_runner_payout_kobo BIGINT,
    p_platform_fee_kobo BIGINT
) RETURNS JSONB AS $$
DECLARE
    v_total BIGINT;
    v_op_id UUID;
    v_journal_id UUID;
    v_reserved_acct UUID;
    v_student_acct UUID;
    v_payable_acct UUID;
    v_revenue_acct UUID;
BEGIN
    IF p_requester_refund_kobo < 0 OR p_runner_payout_kobo < 0 OR p_platform_fee_kobo < 0 THEN
        RAISE EXCEPTION 'Dispute split amounts cannot be negative';
    END IF;
    IF p_runner_payout_kobo > 0 AND p_runner_id IS NULL THEN
        RAISE EXCEPTION 'Cannot pay a runner on an unassigned errand';
    END IF;

    v_total := p_requester_refund_kobo + p_runner_payout_kobo + p_platform_fee_kobo;
    IF v_total <= 0 THEN RAISE EXCEPTION 'Dispute split total must be positive'; END IF;

    SELECT id INTO v_reserved_acct FROM public.accounts WHERE code = '21000';
    SELECT id INTO v_student_acct FROM public.accounts WHERE code = '20000';
    SELECT id INTO v_payable_acct FROM public.accounts WHERE code = '22000';
    SELECT id INTO v_revenue_acct FROM public.accounts WHERE code = '40000';

    INSERT INTO public.financial_operations (operation_type, idempotency_key, status, amount_kobo, user_id, errand_id, completed_at)
    VALUES ('ADJUSTMENT', 'dispute_' || p_errand_id, 'COMPLETED', v_total, p_requester_id, p_errand_id, NOW())
    RETURNING id INTO v_op_id;

    INSERT INTO public.journal_entries (operation_id, description, status)
    VALUES (v_op_id, 'Dispute resolution split for errand ' || p_errand_id, 'DRAFT')
    RETURNING id INTO v_journal_id;

    INSERT INTO public.ledger_entries (journal_id, account_id, amount_kobo, entry_type)
    VALUES (v_journal_id, v_reserved_acct, v_total, 'DEBIT');
    IF p_requester_refund_kobo > 0 THEN
        INSERT INTO public.ledger_entries (journal_id, account_id, amount_kobo, entry_type)
        VALUES (v_journal_id, v_student_acct, p_requester_refund_kobo, 'CREDIT');
        UPDATE public.wallets
           SET balance = balance + (p_requester_refund_kobo / 100.0), last_updated = NOW()
         WHERE user_id = p_requester_id;
    END IF;
    IF p_runner_payout_kobo > 0 THEN
        INSERT INTO public.ledger_entries (journal_id, account_id, amount_kobo, entry_type)
        VALUES (v_journal_id, v_payable_acct, p_runner_payout_kobo, 'CREDIT');
        UPDATE public.wallets
           SET balance = balance + (p_runner_payout_kobo / 100.0),
               total_earned = COALESCE(total_earned, 0) + (p_runner_payout_kobo / 100.0),
               last_updated = NOW()
         WHERE user_id = p_runner_id;
    END IF;
    IF p_platform_fee_kobo > 0 THEN
        INSERT INTO public.ledger_entries (journal_id, account_id, amount_kobo, entry_type)
        VALUES (v_journal_id, v_revenue_acct, p_platform_fee_kobo, 'CREDIT');
    END IF;

    UPDATE public.journal_entries SET status = 'POSTED' WHERE id = v_journal_id;

    RETURN jsonb_build_object('success', true, 'operation_id', v_op_id);
END;
$$ LANGUAGE plpgsql;

COMMIT;
