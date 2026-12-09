-- AI-assisted: Code generated with help from Claude Code
-- (model: Claude Opus 5.5) on 2026-10-30.

-- Usage statistics (PRD 6.6): the Admin page's analytics, and each person's
-- own "My activity" page.
--
-- - Coordinators and operators see progress per language and per dataset.
--   Only coordinators see per-person numbers, as with the people section of
--   Admin.
-- - Everyone sees their own numbers, through the my_* functions, which only
--   ever read the caller's (auth.uid()) data. Speakers don't see review
--   outcomes of their own clips, and contributors never see how they compare
--   to others (PRD 9: no leaderboards). The ranked per-speaker numbers are for
--   coordinators only.
-- - An available prompt is one that isn't retired, in a dataset that isn't
--   retired. It's "recorded" once it has any clip, and "reviewed" once it has
--   at least one clip reviewed as valid. A prompt whose clips were all marked
--   invalid counts as not recorded yet, since it needs a new recording.
--
-- The functions run with elevated rights (security definer) so they can count
-- everyone's clips, and check the caller's role first. "Today" and day
-- boundaries use the time zone the browser passes in (e.g. 'America/Vancouver').

-- Whether the caller can see community-wide usage.
create function public.can_view_usage()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select public.has_role('coordinator') or public.has_role('operator');
$$;

-- One row per available prompt: whether it's recorded and reviewed, and how
-- much audio it has. Recorded audio counts every clip; reviewed audio counts
-- valid clips only. Only the functions below call this; nobody can call it
-- directly.
create function public.prompt_progress()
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
    join public.dataset d on d.id = p.dataset_id
    left join public.clip_record c on c.prompt_id = p.id
    left join public.review_decision r on r.clip_id = c.id
    where p.retired_at is null and d.retired_at is null
    group by p.id
  )
  select id, language_id, dataset_id, has_usable_clip, reviewed, recorded_ms, reviewed_ms
  from per_prompt;
$$;

-- Progress per language: available prompts, how many are recorded and
-- reviewed, and their audio. Languages with no available prompts are
-- included, with zeros.
create function public.language_progress()
returns table (
  language_id varchar,
  language_name text,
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
    l.id,
    l.display_name,
    count(pp.prompt_id),
    count(*) filter (where pp.recorded),
    count(*) filter (where pp.reviewed),
    coalesce(sum(pp.recorded_ms), 0)::bigint,
    coalesce(sum(pp.reviewed_ms), 0)::bigint
  from public.language l
  left join public.prompt_progress() pp on pp.language_id = l.id
  where public.can_view_usage()
  group by l.id, l.display_name
  order by l.display_name;
$$;

-- The same numbers per dataset that isn't retired.
create function public.dataset_progress()
returns table (
  dataset_id varchar,
  dataset_name text,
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
    count(pp.prompt_id),
    count(*) filter (where pp.recorded),
    count(*) filter (where pp.reviewed),
    coalesce(sum(pp.recorded_ms), 0)::bigint,
    coalesce(sum(pp.reviewed_ms), 0)::bigint
  from public.dataset d
  left join public.prompt_progress() pp on pp.dataset_id = d.id
  where d.retired_at is null and public.can_view_usage()
  group by d.id, d.name
  order by coalesce(d.name, d.id);
$$;

-- How many clips are waiting for a review decision. Everyone reviews from one
-- shared queue; clips aren't assigned to reviewers.
create function public.review_backlog()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)
  from public.clip_record c
  where public.can_view_usage()
    and not exists (select 1 from public.review_decision r where r.clip_id = c.id);
$$;

-- How much each person has recorded, for coordinators. Counts every clip,
-- including clips of prompts retired since.
create function public.speaker_stats()
returns table (
  speaker_id uuid,
  display_name text,
  clips bigint,
  recorded_ms bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.display_name, count(*), sum(c.duration_ms)::bigint
  from public.clip_record c
  join public.profile p on p.id = c.speaker_id
  where public.can_manage_people()
  group by p.id, p.display_name
  order by 4 desc, p.display_name;
$$;

-- How many review decisions each person has made, for coordinators. Counts
-- each clip's current decision, so a clip another reviewer re-reviewed counts
-- for them.
create function public.reviewer_stats()
returns table (
  reviewer_id uuid,
  display_name text,
  reviews bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.display_name, count(*)
  from public.review_decision r
  join public.profile p on p.id = r.reviewer_id
  where public.can_manage_people()
  group by p.id, p.display_name
  order by 3 desc, p.display_name;
$$;

-- The caller's own numbers: what they've recorded (without review outcomes)
-- and the review decisions they've made.
create function public.my_usage(p_time_zone text)
returns table (
  clips_today bigint,
  clips_last_7_days bigint,
  total_clips bigint,
  recorded_ms bigint,
  reviews_today bigint,
  total_reviews bigint,
  valid_reviews bigint,
  invalid_reviews bigint,
  corrected_reviews bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with my_clips as (
    select
      count(*) filter (
        where (c.recorded_at at time zone p_time_zone)::date = (now() at time zone p_time_zone)::date
      ) as clips_today,
      count(*) filter (where c.recorded_at >= now() - interval '7 days') as clips_last_7_days,
      count(*) as total_clips,
      coalesce(sum(c.duration_ms), 0)::bigint as recorded_ms
    from public.clip_record c
    where c.speaker_id = (select auth.uid())
  ),
  my_reviews as (
    select
      count(*) filter (
        where (r.reviewed_at at time zone p_time_zone)::date = (now() at time zone p_time_zone)::date
      ) as reviews_today,
      count(*) as total_reviews,
      count(*) filter (where r.status = 'valid') as valid_reviews,
      count(*) filter (where r.status = 'invalid') as invalid_reviews,
      count(*) filter (where r.corrected_text is not null) as corrected_reviews
    from public.review_decision r
    where r.reviewer_id = (select auth.uid())
  )
  select * from my_clips, my_reviews;
$$;

-- The caller's clips recorded and reviews made on each of the last p_days days.
--
-- A review counts on the day of its latest decision: changing a decision
-- moves its reviewed_at (decided 2026-12-08, since changing it is that day's
-- work, and exports only need the latest decision).
create function public.my_daily_activity(p_time_zone text, p_days integer default 30)
returns table (day date, clips bigint, reviews bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with days as (
    select generate_series(
      (now() at time zone p_time_zone)::date - (p_days - 1),
      (now() at time zone p_time_zone)::date,
      interval '1 day'
    )::date as day
  ),
  clips as (
    select (c.recorded_at at time zone p_time_zone)::date as day, count(*) as clips
    from public.clip_record c
    where c.speaker_id = (select auth.uid())
    group by 1
  ),
  reviews as (
    select (r.reviewed_at at time zone p_time_zone)::date as day, count(*) as reviews
    from public.review_decision r
    where r.reviewer_id = (select auth.uid())
    group by 1
  )
  select days.day, coalesce(clips.clips, 0), coalesce(reviews.reviews, 0)
  from days
  left join clips using (day)
  left join reviews using (day)
  order by days.day;
$$;

revoke execute on function public.can_view_usage() from public, anon;
revoke execute on function public.prompt_progress() from public, anon, authenticated;
revoke execute on function public.language_progress() from public, anon;
revoke execute on function public.dataset_progress() from public, anon;
revoke execute on function public.review_backlog() from public, anon;
revoke execute on function public.speaker_stats() from public, anon;
revoke execute on function public.reviewer_stats() from public, anon;
revoke execute on function public.my_usage(text) from public, anon;
revoke execute on function public.my_daily_activity(text, integer) from public, anon;

grant execute on function public.can_view_usage() to authenticated;
grant execute on function public.language_progress() to authenticated;
grant execute on function public.dataset_progress() to authenticated;
grant execute on function public.review_backlog() to authenticated;
grant execute on function public.speaker_stats() to authenticated;
grant execute on function public.reviewer_stats() to authenticated;
grant execute on function public.my_usage(text) to authenticated;
grant execute on function public.my_daily_activity(text, integer) to authenticated;
