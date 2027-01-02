-- Per-user personal read-only MCP access tokens (strict multi-tenant isolation)
create table if not exists public.user_mcp_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  token_hash text not null unique,
  token_prefix text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz null,
  revoked_at timestamptz null
);

alter table public.user_mcp_tokens enable row level security;

drop policy if exists "user_mcp_tokens_select_own" on public.user_mcp_tokens;
create policy "user_mcp_tokens_select_own"
  on public.user_mcp_tokens
  for select
  using (auth.uid() = user_id);

drop policy if exists "user_mcp_tokens_delete_own" on public.user_mcp_tokens;
create policy "user_mcp_tokens_delete_own"
  on public.user_mcp_tokens
  for delete
  using (auth.uid() = user_id);
