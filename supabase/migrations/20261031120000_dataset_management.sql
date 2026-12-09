-- AI-assisted: Code generated with help from Claude Code
-- (model: Claude Opus 5.5) on 2026-10-29.

-- Coordinators can manage whole datasets from the Prompts page's Datasets tab:
-- retire or reactivate them, rename them, change their source, and move their
-- prompts to a different language or category.

-- Retiring a dataset --------------------------------------------------------

-- A retired dataset's prompts aren't offered to speakers. Each prompt keeps
-- its own status, so reactivating the dataset restores exactly what was there.
alter table public.dataset
  add column retired_at timestamptz,
  add column retired_by uuid references public.profile (id),
  add column retired_reason text,
  add constraint dataset_retirement_complete
    check (num_nulls(retired_at, retired_by, retired_reason) in (0, 3));

-- Same as before, but also leaves out prompts in retired datasets.
create or replace function public.next_prompts(
  p_language_id varchar default null,
  p_dataset_id varchar default null,
  p_category_id varchar default null,
  p_limit integer default 5,
  p_randomize boolean default true
)
returns table (
  id integer,
  text text,
  secondary_text text,
  language_id varchar,
  dataset_id varchar,
  category_id varchar,
  external_id text,
  previously_recorded boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    p.id,
    p.text,
    p.secondary_text,
    p.language_id,
    p.dataset_id,
    p.category_id,
    p.external_id,
    exists (
      select 1 from public.clip_record c
      where c.prompt_id = p.id and c.speaker_id = (select auth.uid())
    ) as previously_recorded
  from public.prompt p
  join public.dataset d on d.id = p.dataset_id
  where p.retired_at is null
    and d.retired_at is null
    and (p_language_id is null or p.language_id = p_language_id)
    and (p_dataset_id is null or p.dataset_id = p_dataset_id)
    and (p_category_id is null or p.category_id = p_category_id)
    and not exists (
      select 1 from public.prompt_skip_record s
      where s.prompt_id = p.id and s.speaker_id = (select auth.uid())
    )
    and not exists (
      select 1
      from public.clip_record c
      left join public.review_decision r on r.clip_id = c.id
      where c.prompt_id = p.id
        and c.speaker_id = (select auth.uid())
        and r.status is distinct from 'invalid'
    )
  order by case when p_randomize then random() end, p.id
  limit p_limit;
$$;

-- Coordinator access --------------------------------------------------------

grant update (name, source, retired_at, retired_by, retired_reason)
  on public.dataset to authenticated;

create policy "Prompt managers can edit datasets"
on public.dataset for update to authenticated
using ((select public.can_manage_prompts()))
with check (
  (select public.can_manage_prompts())
  and (retired_by is null or retired_by = (select auth.uid()))
);

-- Datasets with what's in them, for the Datasets tab. Runs with the caller's
-- permissions, so counts only include rows the caller can read.
create view public.dataset_overview with (security_invoker = true) as
select
  d.id,
  d.name,
  d.source,
  d.created_at,
  d.retired_at,
  d.retired_reason,
  (select count(*) from public.prompt p where p.dataset_id = d.id)::integer as prompt_count,
  (
    select count(*) from public.prompt p
    where p.dataset_id = d.id and p.retired_at is null
  )::integer as active_prompt_count,
  (
    select count(*) from public.clip_record c
    join public.prompt p on p.id = c.prompt_id
    where p.dataset_id = d.id
  )::integer as clip_count,
  array(
    select distinct p.language_id from public.prompt p
    where p.dataset_id = d.id order by p.language_id
  ) as language_ids,
  -- A null entry means some prompts have no category.
  array(
    select distinct p.category_id from public.prompt p
    where p.dataset_id = d.id order by p.category_id
  ) as category_ids
from public.dataset d;

grant select on public.dataset_overview to authenticated;

-- Functions -----------------------------------------------------------------

-- Retires datasets (a reason is required) or makes them active again.
create function public.set_datasets_retired(
  p_ids varchar[],
  p_retired boolean,
  p_reason text default null
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  changed integer;
begin
  if not public.can_manage_prompts() then
    raise exception 'Only coordinators can retire datasets.' using errcode = '42501';
  end if;
  if p_retired and coalesce(trim(p_reason), '') = '' then
    raise exception 'A reason is needed to retire a dataset.';
  end if;

  if p_retired then
    update public.dataset
    set retired_at = now(), retired_by = auth.uid(), retired_reason = trim(p_reason)
    where id = any (p_ids) and retired_at is null;
  else
    update public.dataset
    set retired_at = null, retired_by = null, retired_reason = null
    where id = any (p_ids) and retired_at is not null;
  end if;

  get diagnostics changed = row_count;
  return changed;
end;
$$;

-- Updates a dataset's name and source, and moves its prompts between
-- languages and categories. Only this dataset's prompts change.
--
-- p_language_map: {"old language id": "new language id", ...}
-- p_category_map: {"old category id": "new category id" or null, ...}, where
--   the key "" stands for prompts with no category.
-- New languages and categories must already exist.
--
-- A language or category that no prompts use after a move stays in place.
-- Decided 2026-12-08: the Record page's filters hide those with no active
-- prompts (recordable_prompt_groups); management pages still list them.
create function public.update_dataset(
  p_id varchar,
  p_name text,
  p_source text,
  p_language_map jsonb default '{}',
  p_category_map jsonb default '{}'
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.can_manage_prompts() then
    raise exception 'Only coordinators can edit datasets.' using errcode = '42501';
  end if;
  update public.dataset set name = p_name, source = p_source where id = p_id;
  if not found then
    raise exception 'Dataset % doesn''t exist, or you can''t edit it.', p_id;
  end if;

  -- One statement, so swaps (A -> B and B -> A) work.
  if p_language_map <> '{}' or p_category_map <> '{}' then
    update public.prompt p
    set language_id = coalesce(p_language_map ->> p.language_id, p.language_id),
        category_id = case
          when p_category_map ? coalesce(p.category_id, '')
            then p_category_map ->> coalesce(p.category_id, '')
          else p.category_id
        end
    where p.dataset_id = p_id;
  end if;
end;
$$;

revoke execute on function public.set_datasets_retired(varchar[], boolean, text) from public, anon;
revoke execute on function public.update_dataset(varchar, text, text, jsonb, jsonb)
  from public, anon;
grant execute on function public.set_datasets_retired(varchar[], boolean, text) to authenticated;
grant execute on function public.update_dataset(varchar, text, text, jsonb, jsonb)
  to authenticated;
