-- Lektio V4 Master Upgrade migration (2026-12-18)
-- Blueprint §4.1: 10–20 user shared foundation + shared lexeme/cache layer + governance.
-- Safe to run multiple times (idempotent). Every user table has RLS enabled.
--
-- Compatibility notes:
--   * `user_profiles.id` stays the PK (= auth.users.id) so existing client queries keep working.
--   * `schema_l2_cache` renames `core_framework` -> `core_image` (Blueprint name) idempotently.
--   * `lookup_cache` keeps the live reader columns (language_code / ui_locale / normalized_term /
--     sentence_hash / phonetic / meaning / grammar_note / meta) and adds Blueprint extras
--     (lexeme_id / surface_form / branch_id / gloss_zh / gloss_en / clitic_hint / source).

-- =====================================================================
-- 0) Helpers
-- =====================================================================
create extension if not exists pgcrypto;

create or replace function public.is_admin(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_profiles where id = uid and role = 'admin'
  );
$$;

-- =====================================================================
-- 1) Multi-user governance layer
-- =====================================================================
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  display_name text not null default '',
  ui_locale text not null default 'zh-CN',
  active_target_lang text not null default 'en',
  target_languages text[] not null default array['en'],
  role text not null default 'member' check (role in ('admin', 'member')),
  invited_by_code text not null default '',
  daily_prewarm_limit integer not null default 5 check (daily_prewarm_limit >= 0),
  daily_ai_lookup_limit integer not null default 100 check (daily_ai_lookup_limit >= 0),
  onboarding_done boolean not null default false,
  preferences_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_profiles add column if not exists invited_by_code text not null default '';
alter table public.user_profiles add column if not exists preferences_json jsonb not null default '{}'::jsonb;

alter table public.user_profiles enable row level security;

drop policy if exists "user_profiles self select" on public.user_profiles;
create policy "user_profiles self select"
  on public.user_profiles for select
  to authenticated
  using (auth.uid() = id or public.is_admin());

drop policy if exists "user_profiles self insert" on public.user_profiles;
create policy "user_profiles self insert"
  on public.user_profiles for insert
  to authenticated
  with check (auth.uid() = id or public.is_admin());

drop policy if exists "user_profiles self update" on public.user_profiles;
create policy "user_profiles self update"
  on public.user_profiles for update
  to authenticated
  using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());

create index if not exists idx_user_profiles_role on public.user_profiles (role);
create index if not exists idx_user_profiles_target_lang on public.user_profiles (active_target_lang);

grant select, insert, update on public.user_profiles to authenticated;

-- Invite codes (limited-use registration gate) — Blueprint uses `disabled`
create table if not exists public.invite_codes (
  code text primary key,
  max_uses integer not null default 1 check (max_uses > 0),
  used_count integer not null default 0 check (used_count >= 0),
  disabled boolean not null default false,
  expires_at timestamptz,
  note text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.invite_codes add column if not exists disabled boolean not null default false;

-- One-time compatibility if an earlier draft created `active` instead of `disabled`
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'invite_codes' and column_name = 'active'
  ) then
    execute 'update public.invite_codes set disabled = not active';
    execute 'alter table public.invite_codes drop column active';
  end if;
end $$;

alter table public.invite_codes enable row level security;

drop policy if exists "invite_codes admin read" on public.invite_codes;
create policy "invite_codes admin read"
  on public.invite_codes for select
  to authenticated
  using (public.is_admin());

drop policy if exists "invite_codes admin insert" on public.invite_codes;
create policy "invite_codes admin insert"
  on public.invite_codes for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "invite_codes admin update" on public.invite_codes;
create policy "invite_codes admin update"
  on public.invite_codes for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select, insert, update on public.invite_codes to authenticated;

-- Atomic invite redemption callable before sign-up (anon + authenticated).
create or replace function public.redeem_invite_code(p_code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
begin
  if v_code = '' then
    return false;
  end if;
  update public.invite_codes
     set used_count = used_count + 1
   where code = v_code
     and disabled = false
     and used_count < max_uses
     and (expires_at is null or expires_at > now());
  if found then
    return true;
  end if;
  return false;
end;
$$;

revoke all on function public.redeem_invite_code(text) from public;
grant execute on function public.redeem_invite_code(text) to anon, authenticated;

-- Seed one usable invite code for a brand new install (only if table is empty).
insert into public.invite_codes (code, max_uses, used_count, disabled, note)
select 'LEKTIO-2026', 50, 0, false, 'initial seed'
where not exists (select 1 from public.invite_codes);

-- Daily per-user AI quota ledger (soft quota; server degrades silently when exhausted)
create table if not exists public.ai_usage_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default ((now() at time zone 'utc')::date),
  ai_lookups integer not null default 0,
  prewarm_batches integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.ai_usage_daily enable row level security;

drop policy if exists "ai_usage_daily self read" on public.ai_usage_daily;
create policy "ai_usage_daily self read"
  on public.ai_usage_daily for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "ai_usage_daily self write" on public.ai_usage_daily;
create policy "ai_usage_daily self write"
  on public.ai_usage_daily for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "ai_usage_daily self update" on public.ai_usage_daily;
create policy "ai_usage_daily self update"
  on public.ai_usage_daily for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update on public.ai_usage_daily to authenticated;

create or replace function public.consume_user_quota(p_kind text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_day date := ((now() at time zone 'utc')::date);
begin
  if v_uid is null or p_limit is null or p_limit <= 0 then
    return false;
  end if;
  insert into public.ai_usage_daily (user_id, day)
  values (v_uid, v_day)
  on conflict (user_id, day) do nothing;

  if p_kind = 'prewarm' then
    update public.ai_usage_daily
       set prewarm_batches = prewarm_batches + 1, updated_at = now()
     where user_id = v_uid and day = v_day and prewarm_batches < p_limit;
    return found;
  end if;

  update public.ai_usage_daily
     set ai_lookups = ai_lookups + 1, updated_at = now()
   where user_id = v_uid and day = v_day and ai_lookups < p_limit;
  return found;
end;
$$;

revoke all on function public.consume_user_quota(text, integer) from public;
grant execute on function public.consume_user_quota(text, integer) to authenticated;

-- =====================================================================
-- 2) Shared library body (single-copy public documents) + personal progress
-- =====================================================================
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  is_public boolean not null default false,
  lang text not null,
  title text not null,
  series_id text,
  topic_cluster text,
  media_type text not null default 'article'
    check (media_type in ('article', 'epub_chapter', 'podcast', 'audiobook')),
  source_url text,
  audio_url text,
  audio_r2_key text,
  word_count integer not null default 0,
  clean_text text not null default '',
  sentences_json jsonb,
  tokens_json jsonb,
  mwe_spans_json jsonb,
  prewarm_status text not null default 'none',
  -- migration/lookup helpers (not in the doc schema, harmless extras)
  legacy_lesson_id uuid unique,
  content_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists uq_documents_public_content
  on public.documents (lang, content_hash)
  where is_public = true and content_hash is not null;
create index if not exists idx_documents_lang_public
  on public.documents (lang, is_public, created_at desc);
create index if not exists idx_documents_owner
  on public.documents (owner_id, lang, created_at desc);

alter table public.documents enable row level security;

drop policy if exists "documents read public or own" on public.documents;
create policy "documents read public or own"
  on public.documents for select
  to authenticated
  using (is_public = true or owner_id = auth.uid() or public.is_admin());

drop policy if exists "documents insert own" on public.documents;
create policy "documents insert own"
  on public.documents for insert
  to authenticated
  with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "documents update own" on public.documents;
create policy "documents update own"
  on public.documents for update
  to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "documents delete own" on public.documents;
create policy "documents delete own"
  on public.documents for delete
  to authenticated
  using (owner_id = auth.uid() or public.is_admin());

grant select, insert, update, delete on public.documents to authenticated;

create table if not exists public.user_document_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  doc_id uuid not null references public.documents(id) on delete cascade,
  progress_sent_idx integer not null default 0,
  progress_audio_s double precision not null default 0,
  last_hook_sentence text,
  is_archived boolean not null default false,
  last_opened_at timestamptz,
  completed_at timestamptz,
  sync_seq bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, doc_id)
);

create index if not exists idx_user_document_progress_doc
  on public.user_document_progress (doc_id);

alter table public.user_document_progress enable row level security;

drop policy if exists "user_document_progress own read" on public.user_document_progress;
create policy "user_document_progress own read"
  on public.user_document_progress for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "user_document_progress own insert" on public.user_document_progress;
create policy "user_document_progress own insert"
  on public.user_document_progress for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "user_document_progress own update" on public.user_document_progress;
create policy "user_document_progress own update"
  on public.user_document_progress for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_document_progress own delete" on public.user_document_progress;
create policy "user_document_progress own delete"
  on public.user_document_progress for delete
  to authenticated
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.user_document_progress to authenticated;

-- =====================================================================
-- 3) Shared lexemes + surface map + shared caches (Blueprint §4.1)
-- =====================================================================
create table if not exists public.lexemes (
  id text primary key, -- {lang}:{canonical}:{homograph_idx}
  lang text not null,
  kind text not null default 'lemma'
    check (kind in ('lemma', 'mwe_contiguous', 'mwe_discontinuous')),
  canonical_form text not null,
  display_form text not null default '',
  root_group_id text,
  cognate_en_id text,
  is_false_friend boolean not null default false,
  freq_rank integer,
  -- V3.0 word_type mirrored from schema_l2_cache when known (reader helper)
  word_type text not null default 'monosemous'
    check (word_type in ('monosemous', 'polysemous', 'homonymous')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_lexemes_lang_canonical on public.lexemes (lang, canonical_form);

alter table public.lexemes enable row level security;

drop policy if exists "lexemes read authenticated" on public.lexemes;
create policy "lexemes read authenticated"
  on public.lexemes for select
  to authenticated
  using (true);

drop policy if exists "lexemes insert authenticated" on public.lexemes;
create policy "lexemes insert authenticated"
  on public.lexemes for insert
  to authenticated
  with check (true);

drop policy if exists "lexemes update authenticated" on public.lexemes;
create policy "lexemes update authenticated"
  on public.lexemes for update
  to authenticated
  using (true)
  with check (true);

grant select, insert, update on public.lexemes to authenticated;

-- (lang, surface_lower, pos_hint) -> lexeme_id + clitic_meta
create table if not exists public.surface_lemma_map (
  id uuid primary key default gen_random_uuid(),
  lang text not null,
  surface_lower text not null,
  pos_hint text not null default '',
  lexeme_id text not null references public.lexemes(id) on delete cascade,
  clitic_meta jsonb,
  created_at timestamptz not null default now(),
  unique (lang, surface_lower, pos_hint)
);

create index if not exists idx_surface_lemma_map_lexeme on public.surface_lemma_map (lexeme_id);

alter table public.surface_lemma_map enable row level security;

drop policy if exists "surface_lemma_map read authenticated" on public.surface_lemma_map;
create policy "surface_lemma_map read authenticated"
  on public.surface_lemma_map for select
  to authenticated
  using (true);

drop policy if exists "surface_lemma_map insert authenticated" on public.surface_lemma_map;
create policy "surface_lemma_map insert authenticated"
  on public.surface_lemma_map for insert
  to authenticated
  with check (true);

drop policy if exists "surface_lemma_map update authenticated" on public.surface_lemma_map;
create policy "surface_lemma_map update authenticated"
  on public.surface_lemma_map for update
  to authenticated
  using (true)
  with check (true);

grant select, insert, update on public.surface_lemma_map to authenticated;

-- Global shared Layer-2 schema cache (Blueprint name: core_image + brothers + cognate_bridge + model_ver)
create table if not exists public.schema_l2_cache (
  id uuid primary key default gen_random_uuid(),
  lexeme_id text references public.lexemes(id) on delete set null,
  language_code text not null,
  lemma text not null,
  explain_lang text not null,
  word_type text not null default 'monosemous'
    check (word_type in ('monosemous', 'polysemous', 'homonymous')),
  core_image text not null default '',
  branches jsonb not null default '[]'::jsonb,
  collocations jsonb not null default '[]'::jsonb,
  other_homonyms jsonb not null default '[]'::jsonb,
  brothers jsonb not null default '[]'::jsonb,
  cognate_bridge text,
  model_ver text not null default 'v3.0',
  false_friend_alert text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (language_code, lemma, explain_lang)
);

-- Rename legacy core_framework -> core_image without losing rows
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'schema_l2_cache' and column_name = 'core_framework'
  ) then
    if not exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'schema_l2_cache' and column_name = 'core_image'
    ) then
      execute 'alter table public.schema_l2_cache rename column core_framework to core_image';
    else
      execute 'update public.schema_l2_cache set core_image = core_framework where coalesce(core_image, '''') = '''' and coalesce(core_framework, '''') <> ''''';
      execute 'alter table public.schema_l2_cache drop column core_framework';
    end if;
  end if;
end $$;

alter table public.schema_l2_cache add column if not exists core_image text not null default '';
alter table public.schema_l2_cache add column if not exists lexeme_id text references public.lexemes(id) on delete set null;
alter table public.schema_l2_cache add column if not exists brothers jsonb not null default '[]'::jsonb;
alter table public.schema_l2_cache add column if not exists cognate_bridge text;
alter table public.schema_l2_cache add column if not exists model_ver text not null default 'v3.0';
alter table public.schema_l2_cache add column if not exists false_friend_alert text;

alter table public.schema_l2_cache enable row level security;

drop policy if exists "schema_l2_cache authenticated read" on public.schema_l2_cache;
create policy "schema_l2_cache authenticated read"
  on public.schema_l2_cache for select
  to authenticated
  using (true);

drop policy if exists "schema_l2_cache authenticated insert" on public.schema_l2_cache;
create policy "schema_l2_cache authenticated insert"
  on public.schema_l2_cache for insert
  to authenticated
  with check (true);

drop policy if exists "schema_l2_cache authenticated update" on public.schema_l2_cache;
create policy "schema_l2_cache authenticated update"
  on public.schema_l2_cache for update
  to authenticated
  using (true)
  with check (true);

grant select, insert, update on public.schema_l2_cache to authenticated;

-- Shared lookup cache: live reader key + Blueprint §4.1 extras
create table if not exists public.lookup_cache (
  id uuid primary key default gen_random_uuid(),
  language_code text not null,
  ui_locale text not null,
  normalized_term text not null,
  sentence_hash text not null,
  phonetic text not null default '',
  meaning text not null default '',
  grammar_note text not null default '',
  meta jsonb,
  -- Blueprint §4.1 fields (nullable, filled progressively)
  lexeme_id text references public.lexemes(id) on delete set null,
  surface_form text,
  branch_id text,
  gloss_zh text,
  gloss_en text,
  clitic_hint text,
  source text,
  created_at timestamptz not null default now(),
  unique (language_code, ui_locale, normalized_term, sentence_hash)
);

alter table public.lookup_cache add column if not exists meta jsonb;
alter table public.lookup_cache add column if not exists lexeme_id text references public.lexemes(id) on delete set null;
alter table public.lookup_cache add column if not exists surface_form text;
alter table public.lookup_cache add column if not exists branch_id text;
alter table public.lookup_cache add column if not exists gloss_zh text;
alter table public.lookup_cache add column if not exists gloss_en text;
alter table public.lookup_cache add column if not exists clitic_hint text;
alter table public.lookup_cache add column if not exists source text;

alter table public.lookup_cache enable row level security;

drop policy if exists "lookup_cache authenticated read" on public.lookup_cache;
create policy "lookup_cache authenticated read"
  on public.lookup_cache for select
  to authenticated
  using (true);

drop policy if exists "lookup_cache authenticated insert" on public.lookup_cache;
create policy "lookup_cache authenticated insert"
  on public.lookup_cache for insert
  to authenticated
  with check (true);

grant select, insert on public.lookup_cache to authenticated;

-- =====================================================================
-- 3b) Per-user learning state + chat pocket + daily stats (strict RLS)
-- =====================================================================
create table if not exists public.user_lexeme_states (
  user_id uuid not null references auth.users(id) on delete cascade,
  lexeme_id text not null references public.lexemes(id) on delete cascade,
  lang text not null,
  status text not null default 'new'
    check (status in ('new', 'learning', 'known', 'ignored')),
  fsrs_d double precision,
  fsrs_s double precision,
  last_exposure_at timestamptz,
  last_rating smallint,
  lapses integer not null default 0,
  exposures_total integer not null default 0,
  cd_doc_count integer not null default 0,
  recent_doc_ids uuid[] not null default '{}'::uuid[],
  painless_skip_streak integer not null default 0,
  graduation_ready boolean not null default false,
  known_surface_forms jsonb not null default '[]'::jsonb,
  user_note text not null default '',
  sync_seq bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, lexeme_id)
);

create index if not exists idx_user_lexeme_states_user_lang
  on public.user_lexeme_states (user_id, lang, status);

alter table public.user_lexeme_states enable row level security;

drop policy if exists "user_lexeme_states own read" on public.user_lexeme_states;
create policy "user_lexeme_states own read"
  on public.user_lexeme_states for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "user_lexeme_states own insert" on public.user_lexeme_states;
create policy "user_lexeme_states own insert"
  on public.user_lexeme_states for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "user_lexeme_states own update" on public.user_lexeme_states;
create policy "user_lexeme_states own update"
  on public.user_lexeme_states for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_lexeme_states own delete" on public.user_lexeme_states;
create policy "user_lexeme_states own delete"
  on public.user_lexeme_states for delete
  to authenticated
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.user_lexeme_states to authenticated;

-- 3–5 slot chat ammo pocket, hard-capped at 5 rows per user by trigger
create table if not exists public.output_pocket_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lexeme_id text references public.lexemes(id) on delete set null,
  expression text not null,
  gloss text not null default '',
  source_sentence text not null default '',
  used_in_chat_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_output_pocket_items_user on public.output_pocket_items (user_id, created_at);

alter table public.output_pocket_items enable row level security;

drop policy if exists "output_pocket_items own read" on public.output_pocket_items;
create policy "output_pocket_items own read"
  on public.output_pocket_items for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "output_pocket_items own insert" on public.output_pocket_items;
create policy "output_pocket_items own insert"
  on public.output_pocket_items for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "output_pocket_items own update" on public.output_pocket_items;
create policy "output_pocket_items own update"
  on public.output_pocket_items for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "output_pocket_items own delete" on public.output_pocket_items;
create policy "output_pocket_items own delete"
  on public.output_pocket_items for delete
  to authenticated
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.output_pocket_items to authenticated;

create or replace function public.enforce_output_pocket_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.output_pocket_items where user_id = new.user_id) >= 5 then
    raise exception 'output_pocket_items allows at most 5 slots per user';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_output_pocket_limit() from public;

drop trigger if exists trg_output_pocket_limit on public.output_pocket_items;
create trigger trg_output_pocket_limit
  before insert on public.output_pocket_items
  for each row execute procedure public.enforce_output_pocket_limit();

create table if not exists public.user_daily_stats (
  user_id uuid not null references auth.users(id) on delete cascade,
  lang text not null,
  stat_date date not null default ((now() at time zone 'utc')::date),
  words_read integer not null default 0,
  listen_minutes integer not null default 0,
  lexemes_graduated integer not null default 0,
  forms_graduated integer not null default 0,
  mode_used text not null default 'sprint'
    check (mode_used in ('sprint', 'maintenance', 'reserve')),
  updated_at timestamptz not null default now(),
  primary key (user_id, lang, stat_date)
);

alter table public.user_daily_stats enable row level security;

drop policy if exists "user_daily_stats own read" on public.user_daily_stats;
create policy "user_daily_stats own read"
  on public.user_daily_stats for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "user_daily_stats own insert" on public.user_daily_stats;
create policy "user_daily_stats own insert"
  on public.user_daily_stats for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "user_daily_stats own update" on public.user_daily_stats;
create policy "user_daily_stats own update"
  on public.user_daily_stats for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update on public.user_daily_stats to authenticated;

-- =====================================================================
-- 4) Sign-up hook: create both legacy profiles and governance user_profiles
-- =====================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  initial_ui_locale text;
  initial_target_lang text;
  initial_name text;
  initial_invite text;
begin
  initial_ui_locale := coalesce(new.raw_user_meta_data->>'ui_locale', 'zh-CN');
  initial_target_lang := coalesce(new.raw_user_meta_data->>'active_target_lang', 'en');
  initial_name := coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1));
  initial_invite := coalesce(new.raw_user_meta_data->>'invited_by_code', '');

  insert into public.profiles (id, display_name, ui_locale, active_target_lang, target_languages)
  values (
    new.id,
    initial_name,
    initial_ui_locale,
    initial_target_lang,
    array[initial_target_lang]
  )
  on conflict (id) do nothing;

  insert into public.user_profiles (
    id, email, display_name, ui_locale, active_target_lang, target_languages,
    role, invited_by_code, onboarding_done
  )
  values (
    new.id,
    coalesce(new.email, ''),
    initial_name,
    initial_ui_locale,
    initial_target_lang,
    array[initial_target_lang],
    'member',
    initial_invite,
    false
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- =====================================================================
-- 5) One-time idempotent data move (no existing rows are dropped)
-- =====================================================================

-- 5.1 Backfill existing profiles → user_profiles (existing users skip onboarding)
insert into public.user_profiles (
  id, email, display_name, ui_locale, active_target_lang, target_languages,
  role, onboarding_done, created_at, updated_at
)
select
  p.id,
  coalesce(u.email, ''),
  p.display_name,
  p.ui_locale,
  p.active_target_lang,
  p.target_languages,
  'member',
  true,
  p.created_at,
  p.updated_at
from public.profiles p
left join auth.users u on u.id = p.id
on conflict (id) do nothing;

-- 5.2 Promote the first existing user to admin if nobody is admin yet
update public.user_profiles
   set role = 'admin'
 where id = (
   select id from public.user_profiles order by created_at asc, id asc limit 1
 )
   and not exists (select 1 from public.user_profiles where role = 'admin');

-- 5.3 Private / owned lessons → documents (one row per legacy lesson)
insert into public.documents (
  lang, title, clean_text, media_type, source_url, audio_url, word_count,
  is_public, owner_id, legacy_lesson_id, content_hash, created_at, updated_at
)
select
  l.language_code,
  l.title,
  l.content,
  'article',
  l.source_url,
  l.audio_url,
  coalesce(l.word_count, 0),
  false,
  l.user_id,
  l.id,
  md5(l.language_code || ':' || l.content),
  l.created_at,
  coalesce(l.updated_at, l.created_at)
from public.lessons l
where coalesce(l.is_public, false) = false
on conflict (legacy_lesson_id) do nothing;

-- 5.4 Public lessons → single shared documents row per (lang, content hash)
insert into public.documents (
  lang, title, clean_text, media_type, source_url, audio_url, word_count,
  is_public, owner_id, content_hash, created_at, updated_at
)
select distinct on (l.language_code, md5(l.language_code || ':' || l.content))
  l.language_code,
  l.title,
  l.content,
  'article',
  l.source_url,
  l.audio_url,
  coalesce(l.word_count, 0),
  true,
  null,
  md5(l.language_code || ':' || l.content),
  l.created_at,
  coalesce(l.updated_at, l.created_at)
from public.lessons l
where coalesce(l.is_public, false) = true
order by l.language_code, md5(l.language_code || ':' || l.content), l.created_at asc
on conflict do nothing;

-- 5.5 Map each user's legacy lessons into personal progress rows
insert into public.user_document_progress (
  user_id, doc_id, last_opened_at, created_at, updated_at
)
select distinct on (l.user_id, d.id)
  l.user_id,
  d.id,
  coalesce(l.updated_at, l.created_at),
  l.created_at,
  coalesce(l.updated_at, l.created_at)
from public.lessons l
join public.documents d
  on (
    coalesce(l.is_public, false) = false
    and d.legacy_lesson_id = l.id
  )
  or (
    coalesce(l.is_public, false) = true
    and d.is_public = true
    and d.lang = l.language_code
    and d.content_hash = md5(l.language_code || ':' || l.content)
  )
order by l.user_id, d.id, l.created_at asc
on conflict (user_id, doc_id) do nothing;

-- 5.6 Existing user vocab → shared lexemes (id = {lang}:{normalized}:0)
insert into public.lexemes (id, lang, kind, canonical_form, display_form, created_at, updated_at)
select distinct on (uv.language_code, uv.normalized_term)
  uv.language_code || ':' || uv.normalized_term || ':0',
  uv.language_code,
  case when coalesce(uv.is_phrase, false) then 'mwe_contiguous' else 'lemma' end,
  uv.normalized_term,
  coalesce(nullif(uv.term, ''), uv.normalized_term),
  uv.created_at,
  coalesce(uv.updated_at, uv.created_at)
from public.user_vocab uv
where uv.normalized_term <> ''
order by uv.language_code, uv.normalized_term, coalesce(uv.updated_at, uv.created_at) desc
on conflict (id) do nothing;

-- 5.7 Merge known word_type from schema_l2_cache into lexemes (when present)
update public.lexemes lx
   set word_type = s.word_type,
       updated_at = now()
  from (
    select distinct on (language_code, lower(trim(lemma)))
      language_code,
      lower(trim(lemma)) as lemma_norm,
      word_type
    from public.schema_l2_cache
    where word_type in ('monosemous', 'polysemous', 'homonymous')
    order by language_code, lower(trim(lemma)), updated_at desc
  ) s
 where lx.lang = s.language_code
   and lx.canonical_form = s.lemma_norm
   and lx.word_type is distinct from s.word_type;

-- 5.8 Existing user vocab → per-user lexeme states
insert into public.user_lexeme_states (
  user_id, lexeme_id, lang, status, last_exposure_at, exposures_total,
  known_surface_forms, created_at, updated_at
)
select
  uv.user_id,
  uv.language_code || ':' || uv.normalized_term || ':0',
  uv.language_code,
  case
    when uv.status = -1 then 'ignored'
    when uv.status = 5 then 'known'
    when uv.status between 1 and 4 then 'learning'
    else 'new'
  end,
  coalesce(uv.updated_at, uv.created_at),
  1,
  jsonb_build_array(uv.term),
  uv.created_at,
  coalesce(uv.updated_at, uv.created_at)
from public.user_vocab uv
where uv.normalized_term <> ''
on conflict (user_id, lexeme_id) do nothing;

-- =====================================================================
-- 6) Optional verification (run manually after migration)
-- =====================================================================
-- select
--   (select count(*) from public.profiles) as legacy_profiles,
--   (select count(*) from public.user_profiles) as user_profiles;
-- select
--   (select count(*) from public.lessons) as legacy_lessons,
--   (select count(*) from public.documents) as documents;
-- select
--   (select count(distinct (language_code, normalized_term)) from public.user_vocab where status <> -1) as vocab_distinct_terms,
--   (select count(*) from public.lexemes) as lexemes,
--   (select count(*) from public.user_lexeme_states) as user_lexeme_states;
