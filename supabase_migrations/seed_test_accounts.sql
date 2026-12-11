-- =====================================================================
-- ERRANDRUN 1.0 — Idempotent Test Accounts Seed (Student + Runner)
-- Run in Supabase Dashboard -> SQL Editor (Database mode).
--
-- Credentials created / refreshed:
--   1) Student (Requester):
--      Email:    student.test@uniuyo.edu.ng
--      Password: ErrandTest123!
--      Matric:   21/ENG/001
--      Wallet:   ₦10,000
--
--   2) Verified Campus Runner:
--      Email:    runner.test@uniuyo.edu.ng
--      Password: ErrandTest123!
--      Matric:   20/SCI/042
--      Wallet:   ₦2,500 (On Duty)
-- =====================================================================

create extension if not exists pgcrypto;

do $$
declare
  v_student_id uuid;
  v_runner_id  uuid;
  v_pw_hash    text := crypt('ErrandTest123!', gen_salt('bf'));
begin
  -- ── 1. TEST STUDENT (REQUESTER) ────────────────────────────────────
  select id into v_student_id
  from auth.users
  where email = 'student.test@uniuyo.edu.ng'
  limit 1;

  if v_student_id is null then
    v_student_id := gen_random_uuid();

    insert into auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change
    ) values (
      '00000000-0000-0000-0000-000000000000',
      v_student_id,
      'authenticated',
      'authenticated',
      'student.test@uniuyo.edu.ng',
      v_pw_hash,
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Adeola Okon (Test Student)","student_id":"21/ENG/001","phone_number":"08011112222","role":"user"}'::jsonb,
      now(),
      now(),
      '',
      '',
      '',
      ''
    );

    insert into auth.identities (
      id,
      user_id,
      identity_data,
      provider,
      provider_id,
      last_sign_in_at,
      created_at,
      updated_at
    ) values (
      gen_random_uuid(),
      v_student_id,
      jsonb_build_object('sub', v_student_id::text, 'email', 'student.test@uniuyo.edu.ng'),
      'email',
      v_student_id::text,
      now(),
      now(),
      now()
    );
  else
    update auth.users
    set encrypted_password = v_pw_hash,
        email_confirmed_at = coalesce(email_confirmed_at, now()),
        updated_at = now()
    where id = v_student_id;
  end if;

  insert into public.profiles (
    id, full_name, student_id, phone_number, role, verification_status, updated_at
  ) values (
    v_student_id,
    'Adeola Okon',
    '21/ENG/001',
    '08011112222',
    'user',
    'verified',
    now()
  )
  on conflict (id) do update
  set full_name = excluded.full_name,
      student_id = excluded.student_id,
      phone_number = excluded.phone_number,
      role = 'user',
      verification_status = 'verified',
      updated_at = now();

  insert into public.wallets (user_id, balance, total_earned, total_spent)
  values (v_student_id, 10000, 0, 0)
  on conflict (user_id) do update
  set balance = greatest(public.wallets.balance, 10000);

  -- ── 2. TEST CAMPUS RUNNER ──────────────────────────────────────────
  select id into v_runner_id
  from auth.users
  where email = 'runner.test@uniuyo.edu.ng'
  limit 1;

  if v_runner_id is null then
    v_runner_id := gen_random_uuid();

    insert into auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change
    ) values (
      '00000000-0000-0000-0000-000000000000',
      v_runner_id,
      'authenticated',
      'authenticated',
      'runner.test@uniuyo.edu.ng',
      v_pw_hash,
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"David Okafor (Test Runner)","student_id":"20/SCI/042","phone_number":"08033334444","role":"runner"}'::jsonb,
      now(),
      now(),
      '',
      '',
      '',
      ''
    );

    insert into auth.identities (
      id,
      user_id,
      identity_data,
      provider,
      provider_id,
      last_sign_in_at,
      created_at,
      updated_at
    ) values (
      gen_random_uuid(),
      v_runner_id,
      jsonb_build_object('sub', v_runner_id::text, 'email', 'runner.test@uniuyo.edu.ng'),
      'email',
      v_runner_id::text,
      now(),
      now(),
      now()
    );
  else
    update auth.users
    set encrypted_password = v_pw_hash,
        email_confirmed_at = coalesce(email_confirmed_at, now()),
        updated_at = now()
    where id = v_runner_id;
  end if;

  insert into public.profiles (
    id, full_name, student_id, phone_number, role, verification_status, runner_status, updated_at
  ) values (
    v_runner_id,
    'David Okafor',
    '20/SCI/042',
    '08033334444',
    'runner',
    'verified',
    'online',
    now()
  )
  on conflict (id) do update
  set full_name = excluded.full_name,
      student_id = excluded.student_id,
      phone_number = excluded.phone_number,
      role = 'runner',
      verification_status = 'verified',
      runner_status = 'online',
      updated_at = now();

  insert into public.wallets (user_id, balance, total_earned, total_spent)
  values (v_runner_id, 2500, 2500, 0)
  on conflict (user_id) do update
  set balance = greatest(public.wallets.balance, 2500);

  raise notice 'Seeded Test Student (%) and Test Runner (%)', v_student_id, v_runner_id;
end $$;
