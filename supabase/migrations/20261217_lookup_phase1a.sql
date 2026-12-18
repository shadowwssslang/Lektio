-- Lektio Lookup Phase 1A migration (2026-12-17)
-- Run this in Supabase SQL editor before/after deploying. Code degrades gracefully
-- if schema_l2_cache or lookup_cache.meta do not exist yet.

-- 1) Global shared Layer-2 cache: one core framework per (language, lemma, explain_lang).
create table if not exists public.schema_l2_cache (
  id uuid primary key default gen_random_uuid(),
  language_code text not null,
  lemma text not null,
  explain_lang text not null,
  word_type text not null default 'monosemous'
    check (word_type in ('monosemous', 'polysemous', 'homonymous')),
  core_framework text not null default '',
  branches jsonb not null default '[]'::jsonb,
  collocations jsonb not null default '[]'::jsonb,
  other_homonyms jsonb not null default '[]'::jsonb,
  false_friend_alert text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (language_code, lemma, explain_lang)
);

alter table public.schema_l2_cache enable row level security;

drop policy if exists "Authenticated users can read schema l2 cache" on public.schema_l2_cache;
create policy "Authenticated users can read schema l2 cache"
  on public.schema_l2_cache for select
  to authenticated
  using (true);

drop policy if exists "Authenticated users can insert schema l2 cache" on public.schema_l2_cache;
create policy "Authenticated users can insert schema l2 cache"
  on public.schema_l2_cache for insert
  to authenticated
  with check (true);

drop policy if exists "Authenticated users can update schema l2 cache" on public.schema_l2_cache;
create policy "Authenticated users can update schema l2 cache"
  on public.schema_l2_cache for update
  to authenticated
  using (true)
  with check (true);

grant select, insert, update on public.schema_l2_cache to authenticated;

-- 2) Optional V3.0 metadata on lookup_cache (word_type / other_homonyms / false_friend_alert / fallbackToZh).
alter table public.lookup_cache add column if not exists meta jsonb;
