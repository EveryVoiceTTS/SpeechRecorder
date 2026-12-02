-- Export and the daily snapshot (decided 2026-12-02; see the ADR-001 amendment).
-- The storage broker (supabase/functions/storage) runs as the service role and
-- writes exports and snapshots to the community's storage.

-- Every clip matching the filters, with what an export needs: the text, its
-- prompt and dataset, the speaker's id, and the review.
--
-- p_statuses: any of 'valid', 'invalid', 'unreviewed'.
-- The other filters are ignored when null.
create function public.export_clips(
  p_statuses text[],
  p_language_ids varchar[] default null,
  p_dataset_ids varchar[] default null,
  p_speaker_ids uuid[] default null
)
returns table (
  clip_id uuid,
  storage_path text,
  prompt_id integer,
  prompt_external_id text,
  text_recorded text,
  export_text text,
  language_id varchar,
  dataset_id varchar,
  dataset_source text,
  category_id varchar,
  speaker_id uuid,
  recorded_at timestamptz,
  duration_ms integer,
  sample_rate integer,
  review_status text,
  review_reason text,
  corrected_text text,
  reviewer_id uuid,
  reviewed_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    c.id,
    c.storage_path,
    p.id,
    p.external_id,
    c.text_recorded,
    coalesce(r.corrected_text, c.text_recorded),
    p.language_id,
    p.dataset_id,
    d.source,
    p.category_id,
    c.speaker_id,
    c.recorded_at,
    c.duration_ms,
    c.sample_rate,
    r.status,
    r.reason,
    r.corrected_text,
    r.reviewer_id,
    r.reviewed_at
  from public.clip_record c
  join public.prompt p on p.id = c.prompt_id
  join public.dataset d on d.id = p.dataset_id
  left join public.review_decision r on r.clip_id = c.id
  where coalesce(r.status, 'unreviewed') = any (p_statuses)
    and (p_language_ids is null or p.language_id = any (p_language_ids))
    and (p_dataset_ids is null or p.dataset_id = any (p_dataset_ids))
    and (p_speaker_ids is null or c.speaker_id = any (p_speaker_ids))
  order by c.recorded_at;
$$;

-- Only the broker may call it; it checks the coordinator role itself.
revoke execute on function public.export_clips(text[], varchar[], varchar[], uuid[])
  from public, anon, authenticated;
grant execute on function public.export_clips(text[], varchar[], varchar[], uuid[])
  to service_role;

-- The function reads these as the service role, and the snapshot also saves
-- the prompt, dataset, language and category lists. (`prompt`, `clip_record`
-- and `profile` were granted earlier.)
grant select on public.review_decision, public.dataset, public.language, public.category
  to service_role;
