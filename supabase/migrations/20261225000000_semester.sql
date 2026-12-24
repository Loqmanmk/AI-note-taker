-- Phase 3: Ask my semester, teacher insights and past exam papers.
-- Each table is private to its student (RLS). The server works as the student, so these rules apply to it too.

-- One row per AI request (a question, an insights update, a paper read), to apply each plan's daily limit.
-- Students can add rows (the server does it in their name) but never delete them, so the count cannot be reset.
create table public.ai_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('ask', 'insights', 'paper')),
  created_at timestamptz not null default now()
);
create index ai_requests_user_day_idx on public.ai_requests (user_id, created_at desc);
alter table public.ai_requests enable row level security;
create policy "Students read their own AI requests" on public.ai_requests
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Students add their own AI requests" on public.ai_requests
  for insert to authenticated with check ((select auth.uid()) = user_id);

-- The questions read from a past exam paper. The file itself is never kept.
create table public.exam_papers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_key text not null check (char_length(subject_key) between 1 and 200),
  subject_name text not null check (char_length(subject_name) between 1 and 200),
  title text not null default '' check (char_length(title) <= 200),
  year text not null default '' check (char_length(year) <= 20),
  questions jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) <= 60),
  created_at timestamptz not null default now()
);
create index exam_papers_user_subject_idx on public.exam_papers (user_id, subject_key);
alter table public.exam_papers enable row level security;
create policy "Students read their own papers" on public.exam_papers
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Students add their own papers" on public.exam_papers
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Students delete their own papers" on public.exam_papers
  for delete to authenticated using ((select auth.uid()) = user_id);

-- What the teacher stresses and likely exam questions, per subject. Saved so it is only written again
-- when the subject has new classes or papers (source_hash changes).
create table public.subject_insights (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_key text not null check (char_length(subject_key) between 1 and 200),
  insights jsonb not null check (jsonb_typeof(insights) = 'object'),
  source_hash text not null check (char_length(source_hash) <= 100),
  updated_at timestamptz not null default now(),
  primary key (user_id, subject_key)
);
alter table public.subject_insights enable row level security;
create policy "Students read their own insights" on public.subject_insights
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Students save their own insights" on public.subject_insights
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Students update their own insights" on public.subject_insights
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Students delete their own insights" on public.subject_insights
  for delete to authenticated using ((select auth.uid()) = user_id);
