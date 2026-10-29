-- AI-assisted: Code generated with help from Claude Code
-- (model: Claude Opus 5.5) on 2026-10-29.

-- The Review page shows who recorded each clip and who reviewed it, and can
-- filter by speaker (PRD 6.4). This replaces the earlier decision to hide
-- speakers from reviewers.
--
-- People can only read their own `profile` row, and usernames are email
-- addresses, so these functions expose display names only, and only to
-- reviewers and coordinators. They run with elevated rights (security
-- definer) to read other people's profiles, and check the caller's role first.

-- A person's display name, for reviewers and coordinators (null otherwise).
--
-- QUESTION: create_profile_for_new_user() sets a new account's display name
-- to its email address, so reviewers effectively see emails until display
-- names are changed. Should coordinators set one when creating users, or
-- should the default be something else?
create function public.display_name_of(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.display_name
  from public.profile p
  where p.id = p_id
    and (public.has_role('reviewer') or public.has_role('coordinator'));
$$;

-- Everyone who has recorded a clip, for the Review page's speaker filter.
create function public.clip_speakers()
returns table (id uuid, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.display_name
  from public.profile p
  where (public.has_role('reviewer') or public.has_role('coordinator'))
    and exists (select 1 from public.clip_record c where c.speaker_id = p.id)
  order by p.display_name;
$$;

revoke execute on function public.display_name_of(uuid) from public, anon;
revoke execute on function public.clip_speakers() from public, anon;
grant execute on function public.display_name_of(uuid) to authenticated;
grant execute on function public.clip_speakers() to authenticated;

-- Same as before, plus who recorded and who reviewed each clip. New columns
-- go at the end, as `create or replace view` requires.
create or replace view public.clip_overview with (security_invoker = true) as
select
  c.id as clip_id,
  c.prompt_id,
  c.text_recorded,
  p.text as prompt_text,
  p.language_id,
  p.dataset_id,
  c.duration_ms,
  c.recorded_at,
  c.storage_path,
  r.status,
  r.reason,
  r.corrected_text,
  r.reviewer_id,
  r.reviewed_at,
  coalesce(r.corrected_text, c.text_recorded) as export_text,
  c.speaker_id,
  public.display_name_of(c.speaker_id) as speaker_name,
  public.display_name_of(r.reviewer_id) as reviewer_name
from public.clip_record c
join public.prompt p on p.id = c.prompt_id
left join public.review_decision r on r.clip_id = c.id;
