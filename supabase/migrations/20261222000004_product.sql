-- Accounts, brand facts, Media Corner, designs and posted marks. Adds to what is there and removes no data.

-- Onboarding can be skipped, so the old free-text facts may be empty. `profile` holds what the owner typed.
alter table public.brands
  drop constraint brands_facts_check,
  alter column facts set default '',
  add constraint brands_facts_check check (char_length(facts) <= 1500),
  add column profile jsonb not null default '{}';

create table public.media (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind text not null check (kind in ('image', 'pdf')),
  album text not null check (album in ('logo', 'rooms', 'food', 'outside', 'products', 'team', 'events', 'documents')),
  name text not null check (char_length(name) between 1 and 160),
  label text not null default '' check (char_length(label) <= 160),
  favourite boolean not null default false,
  path text not null unique,
  thumb_path text,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  bytes int not null check (bytes > 0),
  width int,
  height int,
  -- The owner said they have the right to use this file.
  rights_confirmed_at timestamptz not null,
  -- For PDFs: when an AI last turned the text into facts to confirm.
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.media (workspace_id, created_at desc);

-- One short statement about the business. Agents see it only when confirmed_at is set.
create table public.brand_facts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  key text not null,
  section text not null,
  text text not null check (char_length(text) between 1 and 1500),
  source text not null check (source in ('owner', 'document')),
  media_id uuid references public.media (id) on delete set null,
  confirmed_at timestamptz,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  unique (workspace_id, key)
);

-- AI calls made outside a run, so one account cannot use up the shared free quota.
create table public.helper_calls (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind text not null check (kind in ('read_pdf', 'suggest', 'reel_plan')),
  tokens int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.helper_calls (workspace_id, created_at desc);

alter table public.runs add column media_ids uuid[] not null default '{}' check (cardinality(media_ids) <= 30);
alter table public.content_items
  add column design jsonb,
  add column posted_at timestamptz;

do $$
declare t text;
begin
  foreach t in array array['media', 'brand_facts', 'helper_calls'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('create policy "members read" on public.%I for select to authenticated using (private.is_member(workspace_id))', t);
  end loop;
end $$;

-- What owners wrote before this change was already used by the agents, so it stays confirmed.
insert into public.brand_facts (workspace_id, key, section, text, source, confirmed_at)
  select workspace_id, 'about', 'about', facts, 'owner', now() from public.brands where facts <> ''
  union all select workspace_id, 'location', 'details', 'Location: ' || location, 'owner', now() from public.brands where location <> ''
  union all select workspace_id, 'contact', 'contact', 'How to book or ask: ' || contact, 'owner', now() from public.brands where contact <> '';
update public.brands set profile = jsonb_build_object('about', facts, 'location', location, 'contact', contact, 'voice', voice);

-- Creates the workspace, membership and brand together. A second call changes nothing.
drop function public.save_brand(text, text, text, text, text, text);
create function public.create_sabha(p_name text, p_industry text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  ws uuid;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.industries i where i.slug = p_industry and i.is_ready) then
    raise exception 'That industry is not ready yet';
  end if;
  -- Two quick clicks must not create two workspaces.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  select m.workspace_id into ws from public.workspace_members m
    where m.user_id = uid and m.role = 'owner' order by m.created_at limit 1;
  if ws is not null then return ws; end if;
  insert into public.workspaces (name, created_by) values (p_name, uid) returning id into ws;
  insert into public.workspace_members (workspace_id, user_id, role) values (ws, uid, 'owner');
  insert into public.brands (workspace_id, industry_slug, name) values (ws, p_industry, p_name);
  return ws;
end $$;
revoke all on function public.create_sabha(text, text) from public, anon;
grant execute on function public.create_sabha(text, text) to authenticated;

-- Private files. The first folder of every path is the workspace id. Only the server writes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
create policy "members read media" on storage.objects for select to authenticated
  using (bucket_id = 'media' and private.is_member(((storage.foldername(name))[1])::uuid));
