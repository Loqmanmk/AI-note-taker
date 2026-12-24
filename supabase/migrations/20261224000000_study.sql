-- Daily review, readiness score and exam plan. Each student reads and writes only their own rows.
-- No AI is involved: the cards are the quiz questions and key terms already in each class.

-- How the student did on each card (spaced repetition). card_key is "<class id>:q<n>" or ":t<n>".
create table public.review_states (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_key text not null check (char_length(card_key) <= 200),
  class_id uuid not null references public.classes (id) on delete cascade,
  due date not null,
  interval_days integer not null default 0 check (interval_days between 0 and 3650),
  ease real not null default 2.5 check (ease between 1.3 and 3.0),
  reps integer not null default 0 check (reps between 0 and 10000),
  lapses integer not null default 0 check (lapses between 0 and 10000),
  last_result text check (last_result in ('right', 'wrong')),
  last_reviewed date,
  updated_at timestamptz not null default now(),
  primary key (user_id, card_key)
);
alter table public.review_states enable row level security;
create policy "Students read their own review states" on public.review_states
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Students add their own review states" on public.review_states
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Students update their own review states" on public.review_states
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Students delete their own review states" on public.review_states
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Days on which the student did their review, for the streak.
create table public.study_days (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  cards integer not null default 0 check (cards between 0 and 10000),
  correct integer not null default 0 check (correct between 0 and 10000),
  primary key (user_id, day)
);
alter table public.study_days enable row level security;
create policy "Students read their own study days" on public.study_days
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Students add their own study days" on public.study_days
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Students update their own study days" on public.study_days
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- One exam date per subject.
create table public.exams (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_key text not null check (char_length(subject_key) <= 200),
  subject_name text not null check (char_length(subject_name) <= 200),
  exam_date date not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, subject_key)
);
alter table public.exams enable row level security;
create policy "Students read their own exams" on public.exams
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Students add their own exams" on public.exams
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Students update their own exams" on public.exams
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Students delete their own exams" on public.exams
  for delete to authenticated using ((select auth.uid()) = user_id);
