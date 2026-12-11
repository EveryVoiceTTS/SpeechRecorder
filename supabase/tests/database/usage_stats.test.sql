-- AI-assisted: Code generated with help from Claude Code
-- (model: Claude Opus 5.5) on 2026-12-11.

-- The Admin page's progress per language and per dataset.

begin;
select plan(3);

select tests.create_user('dddddddd-0000-0000-0000-000000000001', array['coordinator']);
select tests.create_user('dddddddd-0000-0000-0000-000000000002', array['speaker']);
insert into public.language (id, display_name) values ('en', 'English');
insert into public.dataset (id, name, created_by, retired_at, retired_by, retired_reason)
values
  ('current', 'Current', 'dddddddd-0000-0000-0000-000000000001', null, null, null),
  ('old', 'Old', 'dddddddd-0000-0000-0000-000000000001',
    now(), 'dddddddd-0000-0000-0000-000000000001', 'Finished');
insert into public.prompt (text, language_id, dataset_id)
values ('Good morning.', 'en', 'current'), ('Thank you.', 'en', 'old');
insert into public.clip_record
  (id, speaker_id, prompt_id, text_recorded, storage_path, duration_ms, sample_rate, recorded_at)
select gen_random_uuid(), 'dddddddd-0000-0000-0000-000000000002', id, text,
  'recordings/' || id || '/clip.wav', 2000, 48000, now()
from public.prompt where text = 'Thank you.';

select tests.sign_in_as('dddddddd-0000-0000-0000-000000000001');

-- Issue #29: retiring a dataset doesn't take its work out of the numbers.
select set_eq(
  $$ select dataset_id, retired, available, recorded from public.dataset_progress() $$,
  $$ values ('current'::varchar, false, 1::bigint, 0::bigint), ('old', true, 1, 1) $$,
  'retired datasets are listed, marked retired, with their prompts and recordings'
);

select results_eq(
  $$ select available, recorded, recorded_ms from public.language_progress() $$,
  $$ values (2::bigint, 1::bigint, 2000::bigint) $$,
  'a language counts the prompts and recordings of retired datasets too'
);

select tests.sign_out();
select tests.sign_in_as('dddddddd-0000-0000-0000-000000000002');

select is_empty(
  $$ select * from public.dataset_progress() $$,
  'speakers see no dataset progress'
);

select * from finish();
rollback;
