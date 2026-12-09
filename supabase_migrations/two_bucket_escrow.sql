-- =====================================================================
-- Phase 2 (Chowdeck Roadmap): Two-Bucket Escrow (Delivery + Item Budget)
-- Requires: supabase_migrations/escrow_ledger_rpcs.sql already applied.
-- Apply in the Supabase SQL Editor. Safe to re-run.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. Add Item Purchase Budget columns to errands
-- ---------------------------------------------------------------------
ALTER TABLE public.errands
    ADD COLUMN IF NOT EXISTS item_budget NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (item_budget >= 0),
    ADD COLUMN IF NOT EXISTS actual_item_cost NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (actual_item_cost >= 0),
    ADD COLUMN IF NOT EXISTS receipt_photo_url TEXT;

-- ---------------------------------------------------------------------
-- 2. SETTLE WITH ITEM BUDGET:
--    Reserved (21000) -> Runner Payable (22000) [delivery cut + actual item cost]
--                      + Platform Revenue (40000) [platform fee]
--                      + Student Wallet (20000) [unused item budget refund]
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION settle_errand_with_item_budget(
    p_errand_id UUID,
    p_requester_id UUID,
    p_runner_id UUID,
    p_delivery_total_kobo BIGINT,
    p_runner_cut_kobo BIGINT,
    p_platform_fee_kobo BIGINT,
    p_item_budget_kobo BIGINT,
    p_actual_item_cost_kobo BIGINT
) RETURNS JSONB AS $$
DECLARE
    v_total_reserved BIGINT;
    v_runner_total BIGINT;
    v_requester_refund BIGINT;
    v_op_id UUID;
    v_journal_id UUID;
    v_reserved_acct UUID;
    v_payable_acct UUID;
    v_revenue_acct UUID;
    v_student_acct UUID;
BEGIN
    IF (SELECT automated_payouts_paused FROM public.financial_settings WHERE id = 1) THEN
        RAISE EXCEPTION 'Automated payouts are currently paused.';
    END IF;

    IF p_delivery_total_kobo <= 0 OR p_runner_cut_kobo < 0 OR p_platform_fee_kobo < 0 THEN
        RAISE EXCEPTION 'Delivery settlement amounts invalid';
    END IF;
    IF p_delivery_total_kobo <> (p_runner_cut_kobo + p_platform_fee_kobo) THEN
        RAISE EXCEPTION 'Delivery math invalid: % != % + %', p_delivery_total_kobo, p_runner_cut_kobo, p_platform_fee_kobo;
    END IF;
    IF p_item_budget_kobo < 0 OR p_actual_item_cost_kobo < 0 THEN
        RAISE EXCEPTION 'Item budget amounts cannot be negative';
    END IF;
    IF p_actual_item_cost_kobo > p_item_budget_kobo THEN
        RAISE EXCEPTION 'Actual item cost (% kobo) exceeds escrowed item budget (% kobo)', p_actual_item_cost_kobo, p_item_budget_kobo;
    END IF;

    v_total_reserved := p_delivery_total_kobo + p_item_budget_kobo;
    v_runner_total := p_runner_cut_kobo + p_actual_item_cost_kobo;
    v_requester_refund := p_item_budget_kobo - p_actual_item_cost_kobo;

    SELECT id INTO v_reserved_acct FROM public.accounts WHERE code = '21000';
    SELECT id INTO v_payable_acct FROM public.accounts WHERE code = '22000';
    SELECT id INTO v_revenue_acct FROM public.accounts WHERE code = '40000';
    SELECT id INTO v_student_acct FROM public.accounts WHERE code = '20000';

    -- idempotency_key is UNIQUE: prevents double settlement
    INSERT INTO public.financial_operations (operation_type, idempotency_key, status, amount_kobo, user_id, errand_id, completed_at)
    VALUES ('SETTLEMENT', 'settle_' || p_errand_id, 'COMPLETED', v_total_reserved, p_runner_id, p_errand_id, NOW())
    RETURNING id INTO v_op_id;

    INSERT INTO public.journal_entries (operation_id, description, status)
    VALUES (v_op_id, 'Two-bucket errand settlement ' || p_errand_id, 'DRAFT')
    RETURNING id INTO v_journal_id;

    -- DEBIT Reserved (21000) for full escrowed amount (delivery + item budget)
    INSERT INTO public.ledger_entries (journal_id, account_id, amount_kobo, entry_type)
    VALUES (v_journal_id, v_reserved_acct, v_total_reserved, 'DEBIT');

    -- CREDIT Runner Payable (22000) for delivery cut + item reimbursement
    IF v_runner_total > 0 THEN
        INSERT INTO public.ledger_entries (journal_id, account_id, amount_kobo, entry_type)
        VALUES (v_journal_id, v_payable_acct, v_runner_total, 'CREDIT');
    END IF;

    -- CREDIT Platform Revenue (40000)
    IF p_platform_fee_kobo > 0 THEN
        INSERT INTO public.ledger_entries (journal_id, account_id, amount_kobo, entry_type)
        VALUES (v_journal_id, v_revenue_acct, p_platform_fee_kobo, 'CREDIT');
    END IF;

    -- CREDIT Student Wallet (20000) for unused item budget change
    IF v_requester_refund > 0 THEN
        INSERT INTO public.ledger_entries (journal_id, account_id, amount_kobo, entry_type)
        VALUES (v_journal_id, v_student_acct, v_requester_refund, 'CREDIT');
    END IF;

    -- POST Journal (enforces SUM(DEBIT) == SUM(CREDIT))
    UPDATE public.journal_entries SET status = 'POSTED' WHERE id = v_journal_id;

    -- Update Runner wallet projection (only delivery cut adds to total_earned; reimbursement restores outlay)
    UPDATE public.wallets
       SET balance = balance + (v_runner_total / 100.0),
           total_earned = COALESCE(total_earned, 0) + (p_runner_cut_kobo / 100.0),
           last_updated = NOW()
     WHERE user_id = p_runner_id;

    -- Refund unused item budget to requester wallet projection
    IF v_requester_refund > 0 THEN
        UPDATE public.wallets
           SET balance = balance + (v_requester_refund / 100.0),
               total_spent = GREATEST(0, COALESCE(total_spent, 0) - (v_requester_refund / 100.0)),
               last_updated = NOW()
         WHERE user_id = p_requester_id;
    END IF;

    -- Outbox notification to Runner
    INSERT INTO public.notification_outbox (event_type, aggregate_type, aggregate_id, recipient_user_id, event_payload, idempotency_key)
    VALUES ('PAYOUT_CREDITED', 'financial_operation', v_op_id, p_runner_id,
            jsonb_build_object(
                'amount_kobo', v_runner_total,
                'delivery_cut_kobo', p_runner_cut_kobo,
                'reimbursement_kobo', p_actual_item_cost_kobo,
                'errand_id', p_errand_id
            ),
            'outbox_settle_' || p_errand_id);

    -- Outbox notification to Requester if unused change was refunded
    IF v_requester_refund > 0 THEN
        INSERT INTO public.notification_outbox (event_type, aggregate_type, aggregate_id, recipient_user_id, event_payload, idempotency_key)
        VALUES ('ITEM_CHANGE_REFUNDED', 'financial_operation', v_op_id, p_requester_id,
                jsonb_build_object(
                    'refund_kobo', v_requester_refund,
                    'actual_item_cost_kobo', p_actual_item_cost_kobo,
                    'item_budget_kobo', p_item_budget_kobo,
                    'errand_id', p_errand_id
                ),
                'outbox_change_refund_' || p_errand_id);
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'operation_id', v_op_id,
        'runner_total_kobo', v_runner_total,
        'requester_refund_kobo', v_requester_refund
    );
END;
$$ LANGUAGE plpgsql;

COMMIT;
