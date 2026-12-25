-- Phase 5: a private weekly report a student can give a parent.
-- The student creates the link (their consent) and can delete it at any time. Nothing about the
-- parent is stored. The report page reads the student's data on the server, only through this link.
create table public.parent_links (
  token text primary key check (token ~ '^[A-Za-z0-9_-]{20,64}$'),
  user_id uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.parent_links enable row level security;
create policy "Students read their own parent link" on public.parent_links
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Students create their own parent link" on public.parent_links
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Students delete their own parent link" on public.parent_links
  for delete to authenticated using ((select auth.uid()) = user_id);
