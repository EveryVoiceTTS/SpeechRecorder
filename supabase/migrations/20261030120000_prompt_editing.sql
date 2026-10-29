-- AI-assisted: Code generated with help from Claude Code
-- (model: Claude Opus 5.5) on 2026-10-29.

-- Coordinators can edit, retire, and un-retire prompts on the Prompts page.
--
-- Changing the spoken text of a prompt that has been recorded or skipped
-- retires it and creates a new, linked version (`replaces_prompt_id`), so
-- speakers record the new text and existing clips stay with the text they
-- were recorded against. Metadata (secondary text, language, dataset,
-- category, external id) is always edited in place.

-- Roles ---------------------------------------------------------------------

-- Only coordinators manage prompts, matching the Prompts route in
-- SpeechRecorderUI/src/app/core/auth/authorization-policy.ts.
create or replace function public.can_manage_prompts()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select public.has_role('coordinator');
$$;

-- Only reviewers record review decisions, matching the Review route.
-- Coordinators can still read clips and decisions (for usage counts).
drop policy "Reviewers can add decisions" on public.review_decision;
drop policy "Reviewers can change decisions" on public.review_decision;

create policy "Reviewers can add decisions"
on public.review_decision for insert to authenticated
with check ((select auth.uid()) = reviewer_id and (select public.has_role('reviewer')));

create policy "Reviewers can change decisions"
on public.review_decision for update to authenticated
using ((select public.has_role('reviewer')))
with check ((select auth.uid()) = reviewer_id and (select public.has_role('reviewer')));

-- Prompt versions -----------------------------------------------------------

alter table public.prompt
  add column created_at timestamptz not null default now(),
  -- The earlier version this prompt replaced, when its text was edited.
  add column replaces_prompt_id integer references public.prompt (id);

-- A prompt is replaced by at most one newer version.
create unique index prompt_replaces_prompt_id_unique
  on public.prompt (replaces_prompt_id);

-- A new version keeps its predecessor's external id, so external ids only
-- need to be unique among prompts that are still in use.
alter table public.prompt drop constraint prompt_external_id_unique_per_dataset;
create unique index prompt_active_external_id_unique
  on public.prompt (dataset_id, external_id)
  where retired_at is null;

-- Usage counts look up clips by prompt.
create index clip_record_prompt_id_idx on public.clip_record (prompt_id);

-- Coordinator access --------------------------------------------------------

-- Coordinators edit metadata directly. Text and retirement only change through
-- edit_prompt() and set_prompt_retired() below, so versioning can't be skipped.
grant update (secondary_text, language_id, dataset_id, category_id, external_id)
  on public.prompt to authenticated;

create policy "Prompt managers can edit prompts"
on public.prompt for update to authenticated
using ((select public.can_manage_prompts()))
with check ((select public.can_manage_prompts()));

-- Coordinators see every speaker's skip reasons and suggested corrections.
-- One policy covers both readers, so Postgres doesn't evaluate two.
drop policy "Speakers can read their own skips" on public.prompt_skip_record;
create policy "Speakers can read their own skips, prompt managers can read all"
on public.prompt_skip_record for select to authenticated
using ((select auth.uid()) = speaker_id or (select public.can_manage_prompts()));

-- Prompts with how they've been used, for the Prompts page. Runs with the
-- caller's permissions, so counts only include rows the caller can read.
create view public.prompt_overview with (security_invoker = true) as
select
  p.id,
  p.text,
  p.secondary_text,
  p.language_id,
  p.dataset_id,
  p.category_id,
  p.external_id,
  p.created_at,
  p.retired_at,
  p.retired_by,
  p.retired_reason,
  p.replaces_prompt_id,
  (select n.id from public.prompt n where n.replaces_prompt_id = p.id) as replaced_by_id,
  (select count(*) from public.clip_record c where c.prompt_id = p.id)::integer as clip_count,
  (
    select count(*)
    from public.clip_record c
    join public.review_decision r on r.clip_id = c.id
    where c.prompt_id = p.id and r.status = 'invalid'
  )::integer as invalid_clip_count,
  (select count(*) from public.prompt_skip_record s where s.prompt_id = p.id)::integer as skip_count,
  (
    select count(*)
    from public.prompt_skip_record s
    where s.prompt_id = p.id and s.suggestion is not null
  )::integer as suggestion_count
from public.prompt p;

grant select on public.prompt_overview to authenticated;

-- Editing and retiring ------------------------------------------------------

-- These run with elevated rights (security definer) so they can change the
-- text and retirement columns, which coordinators can't update directly. Each
-- checks the caller is a coordinator first.

-- Edits a prompt and returns the id of the prompt that now holds the edit:
-- the same id when edited in place, or a new id when a new version was made.
create function public.edit_prompt(
  p_id integer,
  p_text text,
  p_secondary_text text,
  p_language_id varchar,
  p_dataset_id varchar,
  p_category_id varchar,
  p_external_id text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_prompt public.prompt;
  new_id integer;
begin
  if not public.can_manage_prompts() then
    raise exception 'Only coordinators can edit prompts.' using errcode = '42501';
  end if;

  select * into current_prompt from public.prompt where id = p_id for update;
  if not found then
    raise exception 'Prompt % doesn''t exist.', p_id;
  end if;
  if current_prompt.retired_at is not null then
    raise exception 'Prompt % is retired. Edit its current version instead.', p_id;
  end if;

  if p_text is distinct from current_prompt.text and (
    exists (select 1 from public.clip_record c where c.prompt_id = p_id)
    or exists (select 1 from public.prompt_skip_record s where s.prompt_id = p_id)
  ) then
    update public.prompt
    set retired_at = now(),
        retired_by = auth.uid(),
        retired_reason = 'Replaced by an edited version'
    where id = p_id;

    insert into public.prompt (
      text, secondary_text, language_id, dataset_id, category_id, external_id, replaces_prompt_id
    )
    values (
      p_text, p_secondary_text, p_language_id, p_dataset_id, p_category_id, p_external_id, p_id
    )
    returning id into new_id;
    return new_id;
  end if;

  update public.prompt
  set text = p_text,
      secondary_text = p_secondary_text,
      language_id = p_language_id,
      dataset_id = p_dataset_id,
      category_id = p_category_id,
      external_id = p_external_id
  where id = p_id;
  return p_id;
end;
$$;

-- Retires a prompt (a reason is required) or makes it active again. A prompt
-- that was replaced by an edited version can't be made active again, since
-- that would leave two active versions.
create function public.set_prompt_retired(p_id integer, p_retired boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_prompts() then
    raise exception 'Only coordinators can retire prompts.' using errcode = '42501';
  end if;

  if p_retired then
    if coalesce(trim(p_reason), '') = '' then
      raise exception 'A reason is needed to retire a prompt.';
    end if;
    update public.prompt
    set retired_at = now(), retired_by = auth.uid(), retired_reason = trim(p_reason)
    where id = p_id and retired_at is null;
  else
    if exists (select 1 from public.prompt where replaces_prompt_id = p_id) then
      raise exception 'Prompt % was replaced by an edited version, so it can''t be made active again.', p_id;
    end if;
    update public.prompt
    set retired_at = null, retired_by = null, retired_reason = null
    where id = p_id and retired_at is not null;
  end if;

  if not found then
    raise exception 'Prompt % doesn''t exist or is already %.',
      p_id, case when p_retired then 'retired' else 'active' end;
  end if;
end;
$$;

-- Every version in a prompt's lineage, oldest first.
create function public.prompt_history(p_id integer)
returns setof public.prompt_overview
language sql
stable
security invoker
set search_path = ''
as $$
  with recursive earlier as (
    select id, replaces_prompt_id from public.prompt where id = p_id
    union all
    select p.id, p.replaces_prompt_id
    from public.prompt p
    join earlier e on p.id = e.replaces_prompt_id
  ),
  lineage as (
    select id from earlier where replaces_prompt_id is null
    union all
    select p.id from public.prompt p join lineage l on p.replaces_prompt_id = l.id
  )
  select o.* from public.prompt_overview o join lineage l on o.id = l.id order by o.id;
$$;

revoke execute on function public.edit_prompt(integer, text, text, varchar, varchar, varchar, text)
  from public, anon;
revoke execute on function public.set_prompt_retired(integer, boolean, text) from public, anon;
revoke execute on function public.prompt_history(integer) from public, anon;
grant execute on function public.edit_prompt(integer, text, text, varchar, varchar, varchar, text)
  to authenticated;
grant execute on function public.set_prompt_retired(integer, boolean, text) to authenticated;
grant execute on function public.prompt_history(integer) to authenticated;
