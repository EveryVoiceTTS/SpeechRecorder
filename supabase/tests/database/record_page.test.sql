-- AI-assisted: Code generated with help from Claude Code
-- (model: Claude Opus 5.5) on 2026-12-08.

-- What speakers are offered on the Record page, and what they can't do.

begin;
select plan(6);

select tests.create_user('cccccccc-0000-0000-0000-000000000001', array['coordinator']);
select tests.create_user('cccccccc-0000-0000-0000-000000000002', array['speaker']);
insert into public.language (id, display_name)
values ('crk', 'Plains Cree'), ('oji', 'Ojibwe'), ('typo', 'Tpyo');
insert into public.category (id, display_name) values ('nature', 'Nature'), ('empty', 'Empty');
insert into public.dataset (id, name, created_by, retired_at, retired_by, retired_reason)
values
  ('animals', 'Animals', 'cccccccc-0000-0000-0000-000000000001', null, null, null),
  ('old', 'Old', 'cccccccc-0000-0000-0000-000000000001',
    now(), 'cccccccc-0000-0000-0000-000000000001', 'Replaced');
insert into public.prompt (text, language_id, dataset_id, category_id)
values ('Dog', 'crk', 'animals', 'nature'), ('Cat', 'crk', 'animals', null),
  ('Makwa', 'oji', 'old', 'nature');
-- A retired prompt in an active dataset.
insert into public.prompt (text, language_id, dataset_id, category_id, retired_at, retired_by, retired_reason)
values ('Moose', 'oji', 'animals', 'empty', now(), 'cccccccc-0000-0000-0000-000000000001', 'Typo');

select tests.sign_in_as('cccccccc-0000-0000-0000-000000000002');

select set_eq(
  $$ select language_id, dataset_id, category_id from public.recordable_prompt_groups() $$,
  $$ values ('crk'::varchar, 'animals'::varchar, 'nature'::varchar), ('crk', 'animals', null) $$,
  'only active prompts in active datasets make a filter choice'
);

select set_eq(
  $$ select text from public.next_prompts(p_randomize => false) $$,
  array['Dog', 'Cat'],
  'next_prompts offers the active prompts in active datasets'
);

insert into public.prompt_skip_record (prompt_id, skip_reason)
select id, array['I don''t know how to say it'] from public.prompt where text = 'Dog';
select set_eq(
  $$ select text from public.next_prompts(p_randomize => false) $$,
  array['Cat'],
  'a skipped prompt is not offered to that speaker again'
);

select throws_ok(
  $$ insert into public.prompt (text, language_id, dataset_id) values ('Fish', 'crk', 'animals') $$,
  '42501',
  null,
  'speakers cannot add prompts'
);

select tests.sign_out();
select tests.create_user('cccccccc-0000-0000-0000-000000000003', array['speaker']);
select tests.sign_in_as('cccccccc-0000-0000-0000-000000000003');

select set_eq(
  $$ select text from public.next_prompts(p_randomize => false) $$,
  array['Dog', 'Cat'],
  'another speaker is still offered the skipped prompt'
);
select is_empty(
  $$ select * from public.prompt_skip_record $$,
  'speakers cannot read other speakers'' skips'
);

select * from finish();
rollback;
