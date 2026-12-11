-- =====================================================================
-- ERRANDRUN 1.0 — Real-Time Errand Messages Table + RLS + Realtime
-- Run this in Supabase SQL Editor to persist Student <-> Runner chats.
-- =====================================================================

create table if not exists public.errand_messages (
  id uuid primary key default gen_random_uuid(),
  errand_id uuid not null references public.errands(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) > 0 and char_length(body) <= 1000),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_errand_messages_errand_created
  on public.errand_messages (errand_id, created_at asc);

alter table public.errand_messages enable row level security;

-- Only participants (requester or assigned runner) can read messages on an errand
drop policy if exists "Participants can read errand messages" on public.errand_messages;
create policy "Participants can read errand messages"
  on public.errand_messages
  for select
  using (
    exists (
      select 1 from public.errands e
      where e.id = errand_messages.errand_id
        and (e.requester_id = auth.uid() or e.runner_id = auth.uid())
    )
  );

-- Only participants can send messages as themselves
drop policy if exists "Participants can send errand messages" on public.errand_messages;
create policy "Participants can send errand messages"
  on public.errand_messages
  for insert
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.errands e
      where e.id = errand_messages.errand_id
        and (e.requester_id = auth.uid() or e.runner_id = auth.uid())
    )
  );

-- Participants can mark incoming messages as read
drop policy if exists "Participants can mark messages read" on public.errand_messages;
create policy "Participants can mark messages read"
  on public.errand_messages
  for update
  using (
    sender_id <> auth.uid()
    and exists (
      select 1 from public.errands e
      where e.id = errand_messages.errand_id
        and (e.requester_id = auth.uid() or e.runner_id = auth.uid())
    )
  )
  with check (is_read = true);

-- Enable Supabase Realtime for live chat delivery
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'errand_messages'
  ) then
    alter publication supabase_realtime add table public.errand_messages;
  end if;
end $$;
