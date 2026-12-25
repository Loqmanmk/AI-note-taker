-- Phase 4: photos of the board, and sharing notes with classmates.

-- Board photos taken while recording. Files live in a private bucket, in a folder named after the student.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('board-photos', 'board-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Students upload their own board photos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'board-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Students read their own board photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'board-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Students delete their own board photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'board-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Which photo belongs to which class, and when in the class it was taken.
create table public.class_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  path text not null check (char_length(path) <= 300),
  taken_at_seconds integer not null check (taken_at_seconds between 0 and 86400),
  created_at timestamptz not null default now(),
  unique (class_id, path)
);
create index class_photos_class_idx on public.class_photos (class_id);
alter table public.class_photos enable row level security;
create policy "Students read their own photos" on public.class_photos
  for select to authenticated using ((select auth.uid()) = user_id);
-- A photo can only be added to one of the student's own classes, and must be in their own folder.
create policy "Students add photos to their own classes" on public.class_photos
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and path like (select auth.uid())::text || '/%'
    and exists (select 1 from public.classes c where c.id = class_id and c.user_id = (select auth.uid()))
  );
create policy "Students delete their own photos" on public.class_photos
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Sharing: a student creates a private link to one class. A classmate who opens it can save a copy of
-- the notes into their own account. The copy is theirs; stopping the share does not take it back.
create table public.class_shares (
  token text primary key check (token ~ '^[A-Za-z0-9_-]{20,64}$'),
  class_id uuid not null unique references public.classes (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.class_shares enable row level security;
create policy "Students read their own shares" on public.class_shares
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Students share their own classes" on public.class_shares
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.classes c where c.id = class_id and c.user_id = (select auth.uid()) and c.status = 'ready')
  );
create policy "Students stop their own shares" on public.class_shares
  for delete to authenticated using ((select auth.uid()) = user_id);

-- A saved copy remembers the link it came from, so saving twice gives the same copy.
alter table public.classes add column source_share text check (char_length(source_share) <= 64);
create unique index classes_user_source_share_idx on public.classes (user_id, source_share) where source_share is not null;

-- What anyone with the link may see before saving: the title, subject, date and summary. Nothing else.
create function public.shared_class_preview(share_token text)
returns table (title text, subject text, created_at timestamptz, summary text)
language sql stable security definer set search_path = ''
as $$
  select c.title, c.subject, c.created_at, left(c.pack ->> 'summary', 1200)
  from public.class_shares s
  join public.classes c on c.id = s.class_id
  where s.token = share_token and c.status = 'ready';
$$;
revoke all on function public.shared_class_preview(text) from public;
grant execute on function public.shared_class_preview(text) to anon, authenticated;

-- Saves a copy of a shared class into the signed-in student's account and returns its id.
create function public.save_shared_class(share_token text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  source public.classes;
  copy_id uuid;
begin
  if me is null then
    raise exception 'Sign in to save shared notes.' using errcode = '28000';
  end if;
  select c.* into source
  from public.class_shares s
  join public.classes c on c.id = s.class_id
  where s.token = share_token and c.status = 'ready';
  if not found then
    raise exception 'This link no longer works.' using errcode = 'P0002';
  end if;
  if source.user_id = me then
    return source.id;
  end if;
  select c.id into copy_id from public.classes c where c.user_id = me and c.source_share = share_token;
  if found then
    return copy_id;
  end if;
  insert into public.classes (user_id, title, subject, pack, status, source_share)
  values (me, source.title, source.subject, source.pack, 'ready', share_token)
  returning id into copy_id;
  return copy_id;
end;
$$;
revoke all on function public.save_shared_class(text) from public;
grant execute on function public.save_shared_class(text) to authenticated;
