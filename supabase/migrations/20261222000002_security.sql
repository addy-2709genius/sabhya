-- Access rules.
-- Users can read their own workspace. Everything the engine produces is written by the
-- server with the secret key, after it has checked that the user can see the run.

create function private.is_member(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid())
  );
$$;
revoke all on function private.is_member(uuid) from public;
grant usage on schema private to authenticated;
grant execute on function private.is_member(uuid) to authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','industries','workspaces','workspace_members','brands','agents','skills','agent_skills',
    'runs','run_steps','messages','content_items','content_versions','approvals','calendar_events','decision_log'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;

  foreach t in array array[
    'workspace_members','brands','runs','run_steps','messages','content_items','content_versions',
    'approvals','calendar_events','decision_log'
  ] loop
    execute format(
      'create policy "members read" on public.%I for select to authenticated using (private.is_member(workspace_id))', t);
  end loop;

  foreach t in array array['industries','agents','skills','agent_skills'] loop
    execute format('create policy "signed-in read" on public.%I for select to authenticated using (true)', t);
  end loop;
end $$;

create policy "own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "members read" on public.workspaces for select to authenticated using (private.is_member(id));

-- A profile for every new account.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  return new;
end $$;
revoke all on function private.handle_new_user() from public;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Set-up: creates the workspace, membership and brand together, or updates the brand.
create function public.save_brand(
  p_name text, p_industry text, p_location text, p_facts text, p_contact text, p_voice text
) returns uuid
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
  if ws is null then
    insert into public.workspaces (name, created_by) values (p_name, uid) returning id into ws;
    insert into public.workspace_members (workspace_id, user_id, role) values (ws, uid, 'owner');
  else
    update public.workspaces set name = p_name where id = ws;
  end if;

  insert into public.brands (workspace_id, industry_slug, name, location, facts, contact, voice)
  values (ws, p_industry, p_name, p_location, p_facts, p_contact, p_voice)
  on conflict (workspace_id) do update set
    industry_slug = excluded.industry_slug, name = excluded.name, location = excluded.location,
    facts = excluded.facts, contact = excluded.contact, voice = excluded.voice, updated_at = now();
  return ws;
end $$;
revoke all on function public.save_brand(text, text, text, text, text, text) from public, anon;
grant execute on function public.save_brand(text, text, text, text, text, text) to authenticated;

-- Engine helpers. Only the server may call these.

-- One request at a time may advance a run.
create function public.claim_run(p_run uuid, p_token uuid, p_seconds int) returns setof public.runs
language sql set search_path = '' as $$
  update public.runs set lock_token = p_token, locked_until = now() + make_interval(secs => p_seconds)
  where id = p_run and status = 'running' and (locked_until is null or locked_until < now())
  returning *;
$$;

create function public.release_run(p_run uuid, p_token uuid) returns void
language sql set search_path = '' as $$
  update public.runs set lock_token = null, locked_until = null where id = p_run and lock_token = p_token;
$$;

-- Counts an AI call before it is sent, so a crash can never hide one.
create function public.reserve_call(p_run uuid, p_token uuid) returns boolean
language plpgsql set search_path = '' as $$
begin
  update public.runs set calls_used = calls_used + 1
  where id = p_run and lock_token = p_token and calls_used < call_limit;
  return found;
end $$;

-- Gives the call back when the provider refused it, or records its tokens.
create function public.settle_call(p_run uuid, p_refund boolean, p_tokens int) returns void
language sql set search_path = '' as $$
  update public.runs set
    calls_used = greatest(calls_used - case when p_refund then 1 else 0 end, 0),
    tokens_used = tokens_used + greatest(p_tokens, 0)
  where id = p_run;
$$;

-- A new direction from the owner: keep the research, redo the plan and drafts.
create function public.redirect_run(p_run uuid, p_direction text) returns boolean
language plpgsql set search_path = '' as $$
declare r public.runs;
begin
  update public.runs set epoch = epoch + 1, direction = p_direction, status = 'running',
    pause_reason = null, pause_message = null
  where id = p_run and status <> 'completed' and call_limit - calls_used >= 4
  returning * into r;
  if not found then return false; end if;
  insert into public.messages (workspace_id, run_id, author, kind, body)
  values (r.workspace_id, r.id, 'owner', 'redirect', p_direction);
  return true;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'claim_run(uuid, uuid, int)', 'release_run(uuid, uuid)', 'reserve_call(uuid, uuid)',
    'settle_call(uuid, boolean, int)', 'redirect_run(uuid, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- Live room updates. Realtime applies the read policies above.
alter publication supabase_realtime add table
  public.runs, public.run_steps, public.messages, public.content_items;
