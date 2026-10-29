-- AI-assisted: Code generated with help from Claude Code
-- (model: Claude Opus 5.5) on 2026-10-29.

-- When a coordinator disables an account, that person is signed out:
--
-- 1. The accounts Edge Function ends their sessions (end_sessions() below), so
--    their sign-in can't be renewed.
-- 2. The database stops honouring their existing access token straight away:
--    role checks and their own writes now require an active account. (Access
--    tokens are self-contained and stay valid until they expire, about an
--    hour, so this is what cuts them off immediately.)
-- 3. The app watches the signed-in person's profile over Supabase Realtime and
--    signs them out as soon as their status changes.

-- True when the signed-in user's account is active.
create function public.is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profile
    where id = (select auth.uid()) and status = 'active'
  );
$$;

revoke execute on function public.is_active() from public, anon;
grant execute on function public.is_active() to authenticated;

-- Roles only count while the account is active. Every role-based policy and
-- function goes through has_role(), so this covers reviewing and managing
-- prompts, datasets, and people.
create or replace function public.has_role(p_role text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profile
    where id = (select auth.uid()) and status = 'active' and p_role = any (roles)
  );
$$;

-- Speakers' own writes also need an active account.
drop policy "Speakers can add their own clips" on public.clip_record;
create policy "Speakers can add their own clips"
on public.clip_record for insert to authenticated
with check ((select auth.uid()) = speaker_id and (select public.is_active()));

drop policy "Speakers can add their own skips" on public.prompt_skip_record;
create policy "Speakers can add their own skips"
on public.prompt_skip_record for insert to authenticated
with check ((select auth.uid()) = speaker_id and (select public.is_active()));

-- Ends all of someone's sessions, so they can't renew their sign-in. Only the
-- accounts Edge Function (the service role) may call it.
create function public.end_sessions(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.refresh_tokens where user_id = p_user_id::text;
  delete from auth.sessions where user_id = p_user_id;
$$;

revoke execute on function public.end_sessions(uuid) from public, anon, authenticated;
grant execute on function public.end_sessions(uuid) to service_role;

-- Let the app hear about changes to the signed-in person's own profile.
-- Realtime applies the same row-level security, so people only receive their
-- own row (and coordinators everyone's).
alter publication supabase_realtime add table public.profile;
