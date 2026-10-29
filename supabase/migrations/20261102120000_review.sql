-- AI-assisted: Code generated with help from Claude Code
-- (model: Claude Opus 5.5) on 2026-10-29.

-- Reviewing clips (PRD 5.3, 6.4).
--
-- A reviewer marks each clip valid or invalid. An invalid clip sends its
-- prompt back to the speaker (next_prompts already does this) and isn't
-- exported. A reviewer can also correct a clip's text to match what was
-- actually said: the correction is stored on the review and the clip counts
-- as valid. The prompt itself doesn't change, since a misreading means the
-- reading was wrong, not the prompt.
--
-- Reviewers may review their own clips (decided 2026-10-29, to suit small
-- communities), and don't see who recorded a clip.

alter table public.review_decision
  add column corrected_text text,
  add constraint review_decision_correction_only_when_valid
    check (corrected_text is null or status = 'valid');

-- Clips with their review, for the Review page. Leaves out who recorded each
-- clip. Runs with the caller's permissions: reviewers and coordinators see
-- every clip, speakers only their own.
create view public.clip_overview with (security_invoker = true) as
select
  c.id as clip_id,
  c.prompt_id,
  c.text_recorded,
  -- The prompt's current text, which differs from text_recorded if the prompt
  -- was edited in place after recording.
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
  -- The text an export pairs with this clip's audio. Only valid clips are
  -- exported by default (PRD 6.5).
  coalesce(r.corrected_text, c.text_recorded) as export_text
from public.clip_record c
join public.prompt p on p.id = c.prompt_id
left join public.review_decision r on r.clip_id = c.id;

grant select on public.clip_overview to authenticated;
