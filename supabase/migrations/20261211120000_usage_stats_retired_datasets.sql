-- AI-assisted: Code generated with help from Claude Code
-- (model: Claude Opus 5.5) on 2026-12-11.

-- Retired datasets stay in the usage statistics (GitHub issue #29).
--
-- Retiring a dataset only stops its prompts being offered to speakers; its
-- recordings and reviews are still part of the community's work. So the
-- Admin page's progress per language and per dataset now counts the prompts
-- of retired datasets too, and dataset_progress says which datasets are
-- retired, so the page can mark them. Retired prompts are still left out, as
-- before: they're mostly earlier versions of edited prompts, which would
-- otherwise be counted twice.

-- One row per prompt that isn't retired, whatever its dataset's status.
create or replace function public.prompt_progress()
returns table (
  prompt_id integer,
  language_id varchar,
  dataset_id varchar,
  recorded boolean,
  reviewed boolean,
  recorded_ms bigint,
  reviewed_ms bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with per_prompt as (
    select
      p.id,
      p.language_id,
      p.dataset_id,
      count(*) filter (where r.status = 'valid') > 0 as reviewed,
      count(c.id) filter (where r.status is distinct from 'invalid') > 0 as has_usable_clip,
      coalesce(sum(c.duration_ms), 0)::bigint as recorded_ms,
      coalesce(sum(c.duration_ms) filter (where r.status = 'valid'), 0)::bigint as reviewed_ms
    from public.prompt p
    left join public.clip_record c on c.prompt_id = p.id
    left join public.review_decision r on r.clip_id = c.id
    where p.retired_at is null
    group by p.id
  )
  select id, language_id, dataset_id, has_usable_clip, reviewed, recorded_ms, reviewed_ms
  from per_prompt;
$$;

-- Its return type gains `retired`, so it's dropped and created again.
drop function public.dataset_progress();

-- Progress per dataset, retired ones included and marked.
create function public.dataset_progress()
returns table (
  dataset_id varchar,
  dataset_name text,
  retired boolean,
  available bigint,
  recorded bigint,
  reviewed bigint,
  recorded_ms bigint,
  reviewed_ms bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    d.id,
    d.name,
    d.retired_at is not null,
    count(pp.prompt_id),
    count(*) filter (where pp.recorded),
    count(*) filter (where pp.reviewed),
    coalesce(sum(pp.recorded_ms), 0)::bigint,
    coalesce(sum(pp.reviewed_ms), 0)::bigint
  from public.dataset d
  left join public.prompt_progress() pp on pp.dataset_id = d.id
  where public.can_view_usage()
  group by d.id, d.name, d.retired_at
  order by coalesce(d.name, d.id);
$$;

revoke execute on function public.prompt_progress() from public, anon, authenticated;
revoke execute on function public.dataset_progress() from public, anon;
grant execute on function public.dataset_progress() to authenticated;
