-- AI-assisted: Code generated with help from Claude Code
-- (model: Claude Opus 5.5) on 2026-12-08.

-- Uploading prompts into a dataset that already has some
-- (20261208120000_prompt_upload_matching.sql).

begin;
select plan(10);

-- A coordinator, a speaker, and a dataset with three prompts. Prompt a2 was
-- skipped, so changing its text makes a new version.
select tests.create_user('bbbbbbbb-0000-0000-0000-000000000001', array['coordinator']);
select tests.create_user('bbbbbbbb-0000-0000-0000-000000000002', array['speaker']);
insert into public.language (id, display_name) values ('crk', 'Plains Cree');
insert into public.dataset (id, name, created_by)
values ('animals', 'Animals', 'bbbbbbbb-0000-0000-0000-000000000001');
insert into public.prompt (text, external_id, language_id, dataset_id)
values ('Dog', 'a1', 'crk', 'animals'), ('Kat', 'a2', 'crk', 'animals'),
  ('Mose', 'a3', 'crk', 'animals');
insert into public.prompt_skip_record (speaker_id, prompt_id)
select 'bbbbbbbb-0000-0000-0000-000000000002', id from public.prompt where external_id = 'a2';

select tests.sign_in_as('bbbbbbbb-0000-0000-0000-000000000001');

select results_eq(
  $$ select external_id, text from public.match_uploaded_prompts('animals', array['a1', 'a2', 'zz']) $$,
  $$ values ('a1', 'Dog'), ('a2', 'Kat') $$,
  'match_uploaded_prompts finds the active prompts with those external ids'
);

-- a1 is unchanged, a2 has new text, a4 and the prompt without an id are new.
select is(
  public.import_prompts('crk', 'animals', null, $$[
    {"text": "Dog", "external_id": "a1"},
    {"text": "Cat", "external_id": "a2"},
    {"text": "Horse", "external_id": "a4"},
    {"text": "Bird"}
  ]$$::jsonb, false),
  '{"added": 2, "updated": 0, "unchanged": 1, "kept": 1}'::jsonb,
  'without updating, prompts with new text are kept as they are'
);
select is(
  (select text from public.prompt where external_id = 'a2' and retired_at is null),
  'Kat',
  'a2 still has its old text'
);

select is(
  public.import_prompts('crk', 'animals', null, $$[
    {"text": "Cat", "external_id": "a2"},
    {"text": "Moose", "external_id": "a3", "secondary_text": "an animal"}
  ]$$::jsonb, true),
  '{"added": 0, "updated": 2, "unchanged": 0, "kept": 0}'::jsonb,
  'with updating, prompts with new text are updated'
);
select is(
  (select text from public.prompt where external_id = 'a2' and retired_at is null),
  'Cat',
  'a2 has the new text'
);
select isnt(
  (select replaces_prompt_id from public.prompt where external_id = 'a2' and retired_at is null),
  null,
  'a2 was skipped, so the new text is a new version of it'
);
select is(
  (select count(*)::integer from public.prompt where external_id = 'a3'),
  1,
  'a3 was never recorded or skipped, so it was edited in place'
);
select is(
  (select secondary_text from public.prompt where external_id = 'a3'),
  'an animal',
  'a3 has the new secondary text'
);

select is(
  public.import_prompts('crk', 'animals', null, '[{"text": "Bird"}]'::jsonb, false),
  '{"added": 1, "updated": 0, "unchanged": 0, "kept": 0}'::jsonb,
  'a prompt without an external id is always added, even if its text is there'
);

select tests.sign_out();
select tests.sign_in_as('bbbbbbbb-0000-0000-0000-000000000002');

select throws_ok(
  $$ select public.import_prompts('crk', 'animals', null, '[{"text": "Fish"}]'::jsonb, false) $$,
  '42501',
  'Only coordinators can add prompts.',
  'speakers cannot upload prompts'
);

select * from finish();
rollback;
