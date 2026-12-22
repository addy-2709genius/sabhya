-- Sabhya schema. Every table has Row Level Security (see the next migration).

create schema if not exists private;
revoke all on schema private from public;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

create table public.industries (
  slug text primary key,
  name text not null,
  is_ready boolean not null default false,
  rules jsonb not null default '[]',
  blocked_phrases text[] not null default '{}'
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index on public.workspace_members (user_id);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces (id) on delete cascade,
  industry_slug text not null references public.industries (slug),
  name text not null check (char_length(name) between 1 and 120),
  location text not null default '' check (char_length(location) <= 160),
  facts text not null check (char_length(facts) between 1 and 1500),
  contact text not null default '' check (char_length(contact) <= 300),
  voice text not null default '' check (char_length(voice) <= 400),
  updated_at timestamptz not null default now()
);

create table public.agents (
  slug text primary key,
  name text not null,
  role text not null,
  team text not null check (team in ('strategy','research','content','design','video','social','quality','analytics')),
  stage text not null check (stage in ('research','strategy','draft','critique','compliance')),
  goal text not null,
  instructions text not null,
  output_format text not null,
  stop_condition text not null,
  sort int not null default 0
);

create table public.skills (
  slug text primary key,
  name text not null,
  domain text not null,
  industry_tags text[] not null check (cardinality(industry_tags) > 0),
  applies_to text[] not null default '{}',
  when_to_use text not null,
  steps text[] not null check (cardinality(steps) >= 3),
  input text not null,
  output_format text not null,
  status text not null default 'draft' check (status in ('draft', 'tested'))
);

create table public.agent_skills (
  agent_slug text not null references public.agents (slug) on delete cascade,
  skill_slug text not null references public.skills (slug) on delete cascade,
  primary key (agent_slug, skill_slug)
);
create index on public.agent_skills (skill_slug);

create table public.runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  goal text not null check (char_length(goal) between 1 and 500),
  post_from date not null,
  post_until date not null,
  brand_snapshot jsonb not null,
  status text not null default 'running' check (status in ('running', 'paused', 'completed')),
  pause_reason text check (pause_reason in ('owner','quota','config','call_limit','token_limit','error')),
  pause_message text,
  -- Goes up by one each time the owner redirects. Work from older epochs is kept but not shown.
  epoch int not null default 0,
  direction text check (char_length(direction) <= 500),
  calls_used int not null default 0,
  call_limit int not null default 12,
  tokens_used int not null default 0,
  token_limit int not null default 60000,
  lock_token uuid,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check (post_until >= post_from),
  check (calls_used between 0 and call_limit)
);
create index on public.runs (workspace_id, created_at desc);

create table public.run_steps (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  run_id uuid not null references public.runs (id) on delete cascade,
  epoch int not null default 0,
  step_key text not null,
  stage text not null,
  round int not null default 0,
  agent_slug text references public.agents (slug),
  status text not null default 'working' check (status in ('working', 'waiting', 'done', 'failed')),
  status_note text,
  output jsonb,
  provider text,
  model text,
  skills_used text[] not null default '{}',
  tokens int not null default 0,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (run_id, epoch, step_key)
);
create index on public.run_steps (workspace_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  run_id uuid not null references public.runs (id) on delete cascade,
  step_id uuid unique references public.run_steps (id) on delete cascade,
  author text not null check (author in ('owner', 'agent', 'system')),
  agent_slug text references public.agents (slug),
  kind text not null default 'note' check (kind in ('note', 'comment', 'redirect')),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index on public.messages (run_id, created_at);
create index on public.messages (workspace_id);

create table public.content_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  run_id uuid not null references public.runs (id) on delete cascade,
  epoch int not null default 0,
  item_key text not null,
  position int not null default 0,
  format text not null check (format in ('post', 'reel_script')),
  channel text not null default 'instagram',
  purpose text not null default '',
  suggested_date date,
  current_version int not null default 1,
  body jsonb not null,
  check_result jsonb,
  status text not null default 'draft' check (status in ('draft', 'needs_changes', 'ready', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  unique (run_id, epoch, item_key)
);
create index on public.content_items (workspace_id);

create table public.content_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  content_item_id uuid not null references public.content_items (id) on delete cascade,
  version int not null,
  body jsonb not null,
  author text not null check (author in ('agent', 'owner')),
  created_at timestamptz not null default now(),
  unique (content_item_id, version)
);
create index on public.content_versions (workspace_id);

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  content_item_id uuid not null references public.content_items (id) on delete cascade,
  version int not null,
  decision text not null check (decision in ('approved', 'rejected')),
  note text,
  decided_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.approvals (workspace_id);
create index on public.approvals (content_item_id);

create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  content_item_id uuid not null unique references public.content_items (id) on delete cascade,
  scheduled_for timestamptz not null,
  created_at timestamptz not null default now()
);
create index on public.calendar_events (workspace_id, scheduled_for);

create table public.decision_log (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  run_id uuid references public.runs (id) on delete cascade,
  decision text not null,
  reason text not null,
  decided_by text not null,
  created_at timestamptz not null default now()
);
create index on public.decision_log (workspace_id, created_at desc);
create index on public.decision_log (run_id);
