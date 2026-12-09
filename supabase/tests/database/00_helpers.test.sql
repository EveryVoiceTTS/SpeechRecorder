-- AI-assisted: Code generated with help from Claude Code
-- (model: Claude Opus 5.5) on 2026-12-08.

-- Database tests, run with `supabase test db` (pgTAP) against a local
-- Supabase with every migration applied: see .github/workflows/supabase-tests.yml.
-- Files run in name order. This first one creates the helpers the others use,
-- in a `tests` schema the app never uses, and keeps them (commit): the
-- database is thrown away after the run. Every other file rolls back.

begin;

create schema if not exists tests;

-- Creates an auth user, who gets a profile from the new-user trigger, with
-- these roles.
create or replace function tests.create_user(p_id uuid, p_roles text[])
returns void
language sql
as $$
  insert into auth.users (id, email, aud, role)
  values (p_id, p_id || '@example.com', 'authenticated', 'authenticated');
  update public.profile set roles = p_roles where id = p_id;
$$;

-- Acts as this user until tests.sign_out() or the end of the transaction:
-- the `authenticated` role, so row-level security applies, with auth.uid()
-- returning their id.
create or replace function tests.sign_in_as(p_id uuid)
returns void
language plpgsql
as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_id, 'role', 'authenticated')::text,
    true
  );
  set local role authenticated;
end;
$$;

-- Back to the test runner's own role, which bypasses row-level security.
create or replace function tests.sign_out()
returns void
language plpgsql
as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end;
$$;

grant usage on schema tests to authenticated;
grant execute on all functions in schema tests to authenticated;

select plan(2);

select tests.create_user('aaaaaaaa-0000-0000-0000-000000000001', array['coordinator']);
select is(
  (select roles from public.profile where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  array['coordinator'],
  'a new auth user gets a profile, with the roles the test asks for'
);

select tests.sign_in_as('aaaaaaaa-0000-0000-0000-000000000001');
select ok(public.can_manage_prompts(), 'signed in as a coordinator, they can manage prompts');
select tests.sign_out();

-- Keep the helpers, but not the user.
delete from public.profile where id = 'aaaaaaaa-0000-0000-0000-000000000001';
delete from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000001';

select * from finish();
commit;
