-- Run this entire file in Supabase Dashboard → SQL Editor.
create table if not exists public.dates (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  title text not null check (char_length(title) between 1 and 70),
  location text default '',
  coords text default '',
  notes text default '',
  mood text default '',
  ratings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists dates_user_date_idx on public.dates (user_id, date desc);
alter table public.dates enable row level security;

create policy "Users can read their own dates" on public.dates for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can add their own dates" on public.dates for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update their own dates" on public.dates for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own dates" on public.dates for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on table public.dates to authenticated;
