-- LingFlow Database Schema (Multi-User + Multi-Language + RLS)
-- Run this entire script once in your Supabase SQL Editor.

-- 1. User Profiles (UI Locale + Active Target Language)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  ui_locale text not null default 'zh-CN',
  active_target_lang text not null default 'en',
  target_languages text[] not null default array['en'],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

-- Auto-create profile when a user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  initial_ui_locale text;
  initial_target_lang text;
  initial_name text;
begin
  initial_ui_locale := coalesce(new.raw_user_meta_data->>'ui_locale', 'zh-CN');
  initial_target_lang := coalesce(new.raw_user_meta_data->>'active_target_lang', 'en');
  initial_name := coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1));

  insert into public.profiles (id, display_name, ui_locale, active_target_lang, target_languages)
  values (
    new.id,
    initial_name,
    initial_ui_locale,
    initial_target_lang,
    array[initial_target_lang]
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Lessons (Articles / Imported Content)
create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  language_code text not null,
  title text not null,
  content text not null,
  source_url text,
  audio_url text,
  voice_id text,
  word_count integer not null default 0,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_lessons_user_lang
  on public.lessons (user_id, language_code, created_at desc);

alter table public.lessons enable row level security;

create policy "Users can view own or public lessons"
  on public.lessons for select
  using (auth.uid() = user_id or is_public = true);

create policy "Users can insert own lessons"
  on public.lessons for insert
  with check (auth.uid() = user_id);

create policy "Users can update own lessons"
  on public.lessons for update
  using (auth.uid() = user_id);

create policy "Users can delete own lessons"
  on public.lessons for delete
  using (auth.uid() = user_id);

-- 3. User Vocabulary (LingQ 5-level tracking per language)
-- status: 1=New LingQ, 2=Recognized, 3=Familiar, 4=Learned, 5=Known, -1=Ignored
create table if not exists public.user_vocab (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  language_code text not null,
  term text not null,
  normalized_term text not null,
  is_phrase boolean not null default false,
  status smallint not null default 1 check (status in (-1, 1, 2, 3, 4, 5)),
  meaning text not null default '',
  phonetic text not null default '',
  context_sentence text not null default '',
  next_review_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, language_code, normalized_term)
);

create index if not exists idx_user_vocab_user_lang
  on public.user_vocab (user_id, language_code);

alter table public.user_vocab enable row level security;

create policy "Users can view own vocab"
  on public.user_vocab for select
  using (auth.uid() = user_id);

create policy "Users can insert own vocab"
  on public.user_vocab for insert
  with check (auth.uid() = user_id);

create policy "Users can update own vocab"
  on public.user_vocab for update
  using (auth.uid() = user_id);

create policy "Users can delete own vocab"
  on public.user_vocab for delete
  using (auth.uid() = user_id);

-- 4. Shared AI Contextual Lookup Cache (Saves API cost across users)
create table if not exists public.lookup_cache (
  id uuid primary key default gen_random_uuid(),
  language_code text not null,
  ui_locale text not null,
  normalized_term text not null,
  sentence_hash text not null,
  phonetic text not null default '',
  meaning text not null default '',
  grammar_note text not null default '',
  created_at timestamptz not null default now(),
  unique (language_code, ui_locale, normalized_term, sentence_hash)
);

alter table public.lookup_cache enable row level security;

create policy "Authenticated users can read lookup cache"
  on public.lookup_cache for select
  to authenticated
  using (true);

create policy "Authenticated users can insert lookup cache"
  on public.lookup_cache for insert
  to authenticated
  with check (true);

-- 5. Table-level grants for authenticated API access (RLS enforces per-user isolation)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.lessons to authenticated;
grant select, insert, update, delete on public.user_vocab to authenticated;
grant select, insert on public.lookup_cache to authenticated;
