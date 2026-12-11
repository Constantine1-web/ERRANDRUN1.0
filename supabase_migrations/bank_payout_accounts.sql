-- =====================================================================
-- ERRANDRUN 1.0 — Verified Bank Account & Paystack Transfer Recipient
-- Run in Supabase SQL Editor (Database mode).
-- =====================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS bank_name VARCHAR(100),
  ADD COLUMN IF NOT EXISTS bank_code VARCHAR(20),
  ADD COLUMN IF NOT EXISTS account_number VARCHAR(20),
  ADD COLUMN IF NOT EXISTS account_name VARCHAR(120),
  ADD COLUMN IF NOT EXISTS paystack_recipient_code VARCHAR(100),
  ADD COLUMN IF NOT EXISTS bank_verified_at TIMESTAMPTZ;
