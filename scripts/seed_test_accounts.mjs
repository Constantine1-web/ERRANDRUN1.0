/**
 * Seeds deterministic Test Student & Test Runner accounts using Supabase Admin API.
 * Usage:
 *   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/seed_test_accounts.mjs
 */
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const ACCOUNTS = [
  {
    email: 'student.test@uniuyo.edu.ng',
    password: 'ErrandTest123!',
    full_name: 'Adeola Okon',
    student_id: '21/ENG/001',
    phone_number: '08011112222',
    role: 'user',
    verification_status: 'verified',
    wallet_balance: 10000,
  },
  {
    email: 'runner.test@uniuyo.edu.ng',
    password: 'ErrandTest123!',
    full_name: 'David Okafor',
    student_id: '20/SCI/042',
    phone_number: '08033334444',
    role: 'runner',
    verification_status: 'verified',
    runner_status: 'online',
    wallet_balance: 2500,
  },
];

async function upsertAccount(acct) {
  const { data: listData } = await supabase.auth.admin.listUsers();
  const existing = listData?.users?.find((u) => u.email === acct.email);

  let userId;
  if (existing) {
    userId = existing.id;
    await supabase.auth.admin.updateUserById(userId, {
      password: acct.password,
      email_confirm: true,
    });
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email: acct.email,
      password: acct.password,
      email_confirm: true,
      user_metadata: {
        full_name: acct.full_name,
        student_id: acct.student_id,
        phone_number: acct.phone_number,
        role: acct.role,
      },
    });
    if (error) throw error;
    userId = data.user.id;
  }

  const profilePayload = {
    id: userId,
    full_name: acct.full_name,
    student_id: acct.student_id,
    phone_number: acct.phone_number,
    role: acct.role,
    verification_status: acct.verification_status,
    ...(acct.runner_status ? { runner_status: acct.runner_status } : {}),
    updated_at: new Date().toISOString(),
  };

  const { error: profileErr } = await supabase.from('profiles').upsert(profilePayload);
  if (profileErr) throw profileErr;

  const { error: walletErr } = await supabase
    .from('wallets')
    .upsert({ user_id: userId, balance: acct.wallet_balance }, { onConflict: 'user_id' });
  if (walletErr) throw walletErr;

  return userId;
}

async function main() {
  for (const acct of ACCOUNTS) {
    const id = await upsertAccount(acct);
    console.log(`Ready: ${acct.role.toUpperCase()} | ${acct.email} / ${acct.password} (id: ${id})`);
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
