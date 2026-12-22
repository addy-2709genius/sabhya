-- Room for the 44 agents and 440 skills in agents-and-skills-44/agents.json.
-- The first five agents and ten skills are replaced. Past runs keep the ids of the agents that did the work.

alter table public.run_steps drop constraint run_steps_agent_slug_fkey;
alter table public.messages drop constraint messages_agent_slug_fkey;

delete from public.agent_skills;
delete from public.skills;
delete from public.agents;

-- `role` holds the agent's job. `runs_when` and `core` are the file's own rules for choosing agents.
alter table public.agents
  drop column team, drop column goal, drop column instructions, drop column output_format, drop column stop_condition,
  drop constraint agents_stage_check,
  add constraint agents_stage_check check (stage in ('discover', 'strategy', 'create', 'refine', 'publish')),
  add column runs_when text not null,
  add column core boolean not null,
  -- Set the first time this agent finishes a step with a real AI reply.
  add column first_run_at timestamptz;

alter table public.skills
  drop column name, drop column domain, drop column industry_tags, drop column applies_to, drop column when_to_use,
  drop column steps, drop column input, drop column output_format, drop column status,
  add column how text not null,
  add column sort int not null default 0;

alter table public.runs
  add column mode text not null default 'quick' check (mode in ('quick', 'full')),
  add column channels text[] not null default '{instagram}' check (cardinality(channels) > 0 and channels <@ '{instagram,facebook,linkedin}'),
  add column formats text[] not null default '{post,reel_script}' check (cardinality(formats) > 0 and formats <@ '{post,carousel,reel_script}'),
  add column language text not null default '' check (char_length(language) <= 40);

alter table public.content_items
  drop constraint content_items_format_check,
  add constraint content_items_format_check check (format in ('post', 'carousel', 'reel_script')),
  add column suggested_time text check (suggested_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
