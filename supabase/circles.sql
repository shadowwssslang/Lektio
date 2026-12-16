-- Lektio Private Circle (Invite-Only Friends Reading Club)
-- Run this script once in your Supabase SQL Editor to enable Private Circles & Shared Cloud Bookshelves.
-- Strict RLS: Public / non-member users can NEVER read any circle or circle course.

-- 1. Private Circles
create table if not exists public.circles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  invite_code text not null unique,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 2. Circle Members
create table if not exists public.circle_members (
  circle_id uuid not null references public.circles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null default '',
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);

create index if not exists idx_circle_members_user on public.circle_members (user_id);

-- 3. Circle Shared Courses (EPUBs, Graded Packs, Modern Novels shared ONLY inside the circle)
create table if not exists public.circle_courses (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  uploader_id uuid not null references auth.users(id) on delete cascade,
  uploader_name text not null default '',
  slug text not null unique,
  language_code text not null,
  title text not null,
  author text not null default '',
  description text not null default '',
  level text not null default 'Intermediate 1',
  short_level text not null default 'Int 1',
  cover_image_url text,
  tags text[] not null default array[]::text[],
  chapters jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_circle_courses_circle_lang
  on public.circle_courses (circle_id, language_code, created_at desc);

-- 4. Helper function (SECURITY DEFINER avoids recursive RLS on circle_members)
create or replace function public.is_circle_member(cid uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.circle_members
    where circle_id = cid and user_id = auth.uid()
  );
$$;

-- 5. Enable RLS on all 3 tables
alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.circle_courses enable row level security;

-- Circles policies
drop policy if exists "Members can view their circles" on public.circles;
create policy "Members can view their circles"
  on public.circles for select
  using (owner_id = auth.uid() or public.is_circle_member(id));

drop policy if exists "Authenticated users can create circles" on public.circles;
create policy "Authenticated users can create circles"
  on public.circles for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "Owners can update their circles" on public.circles;
create policy "Owners can update their circles"
  on public.circles for update
  using (owner_id = auth.uid());

drop policy if exists "Owners can delete their circles" on public.circles;
create policy "Owners can delete their circles"
  on public.circles for delete
  using (owner_id = auth.uid());

-- Circle members policies
drop policy if exists "Members can view circle roster" on public.circle_members;
create policy "Members can view circle roster"
  on public.circle_members for select
  using (public.is_circle_member(circle_id));

drop policy if exists "Owners can add themselves" on public.circle_members;
create policy "Owners can add themselves"
  on public.circle_members for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.circles c where c.id = circle_id and c.owner_id = auth.uid())
  );

drop policy if exists "Members can leave circle" on public.circle_members;
create policy "Members can leave circle"
  on public.circle_members for delete
  using (
    user_id = auth.uid()
    or exists (select 1 from public.circles c where c.id = circle_id and c.owner_id = auth.uid())
  );

-- Circle courses policies (STRICT: ONLY circle members can read or upload)
drop policy if exists "Circle members can view circle courses" on public.circle_courses;
create policy "Circle members can view circle courses"
  on public.circle_courses for select
  using (public.is_circle_member(circle_id));

drop policy if exists "Circle members can publish courses" on public.circle_courses;
create policy "Circle members can publish courses"
  on public.circle_courses for insert
  to authenticated
  with check (uploader_id = auth.uid() and public.is_circle_member(circle_id));

drop policy if exists "Uploader or circle owner can update course" on public.circle_courses;
create policy "Uploader or circle owner can update course"
  on public.circle_courses for update
  using (
    uploader_id = auth.uid()
    or exists (select 1 from public.circles c where c.id = circle_id and c.owner_id = auth.uid())
  );

drop policy if exists "Uploader or circle owner can delete course" on public.circle_courses;
create policy "Uploader or circle owner can delete course"
  on public.circle_courses for delete
  using (
    uploader_id = auth.uid()
    or exists (select 1 from public.circles c where c.id = circle_id and c.owner_id = auth.uid())
  );

-- 6. Secure Invite-Code Join RPC (non-members cannot scan invite codes)
create or replace function public.join_circle_by_code(p_invite_code text, p_display_name text default '')
returns public.circles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_circle public.circles;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_circle
  from public.circles
  where upper(trim(invite_code)) = upper(trim(p_invite_code))
  limit 1;

  if v_circle.id is null then
    raise exception 'Invalid invite code';
  end if;

  insert into public.circle_members (circle_id, user_id, display_name, role)
  values (v_circle.id, v_uid, coalesce(nullif(trim(p_display_name), ''), 'Member'), 'member')
  on conflict (circle_id, user_id) do nothing;

  return v_circle;
end;
$$;

-- 7. Grants
grant select, insert, update, delete on public.circles to authenticated;
grant select, insert, update, delete on public.circle_members to authenticated;
grant select, insert, update, delete on public.circle_courses to authenticated;
grant execute on function public.is_circle_member(uuid) to authenticated;
grant execute on function public.join_circle_by_code(text, text) to authenticated;
