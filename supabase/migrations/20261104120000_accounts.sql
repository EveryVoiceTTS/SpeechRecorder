-- AI-assisted: Code generated with help from Claude Code
-- (model: Claude Opus 5.5) on 2026-10-29.

-- Accounts without email (decided 2026-10-29).
--
-- Coordinators invite people with one-time, expiring invite links. The person
-- picks a username and password; the `accounts` Edge Function
-- (supabase/functions/accounts) creates their account, which stays pending
-- (banned at the auth level) until a coordinator approves it. Forgotten
-- passwords use coordinator-issued, one-time reset links. Supabase never
-- sends an email, and public sign-up stays off.
--
-- Codes are 20 random characters (about 100 bits). Only their SHA-256 hash is
-- stored, and coordinators can't read the hashes.

-- Account status ------------------------------------------------------------

-- pending: redeemed an invite, waiting for a coordinator's approval
-- active: can sign in
-- disabled: a coordinator turned the account off
-- The Edge Function keeps this in step with the auth-level ban.
alter table public.profile
  add column status text not null default 'active'
    check (status in ('pending', 'active', 'disabled'));

-- True when the signed-in user may manage people (the Admin page's people
-- section).
create function public.can_manage_people()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select public.has_role('coordinator');
$$;

revoke execute on function public.can_manage_people() from public, anon;
grant execute on function public.can_manage_people() to authenticated;

-- has_role() reads the caller's profile. Policies on `profile` itself now call
-- it, so it must bypass row-level security (security definer) or those
-- policies would recurse. It still only reads the caller's own row.
create or replace function public.has_role(p_role text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profile
    where id = (select auth.uid()) and p_role = any (roles)
  );
$$;

-- Everyone can read their own profile; coordinators can read everyone's. One
-- policy covers both, so Postgres doesn't evaluate two.
drop policy "Authenticated users can read their own profile" on public.profile;
create policy "People can read their own profile, people managers can read all"
on public.profile for select to authenticated
using ((select auth.uid()) = id or (select public.can_manage_people()));

-- Coordinators can change display names and roles. Status only changes
-- through the Edge Function, which also updates the auth-level ban.

grant update (display_name, roles) on public.profile to authenticated;

create policy "People managers can edit profiles"
on public.profile for update to authenticated
using ((select public.can_manage_people()))
with check ((select public.can_manage_people()));

-- Don't let an instance lock itself out: a coordinator can't remove their own
-- coordinator role, and the last active coordinator can't lose the role or be
-- disabled.
create function public.keep_a_coordinator()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if 'coordinator' = any (old.roles) and old.status = 'active'
     and not ('coordinator' = any (new.roles) and new.status = 'active') then
    if new.id = auth.uid() then
      raise exception 'You can''t remove your own coordinator access.';
    end if;
    if not exists (
      select 1 from public.profile p
      where p.id <> new.id and 'coordinator' = any (p.roles) and p.status = 'active'
    ) then
      raise exception 'There must always be at least one active coordinator.';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.keep_a_coordinator() from public, anon, authenticated;

create trigger keep_a_coordinator
before update of roles, status on public.profile
for each row execute function public.keep_a_coordinator();

-- New accounts take their username and display name from the user metadata
-- the Edge Function sets, falling back to the email as before. Invited people
-- therefore get the display name the coordinator chose.
create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profile (id, username, display_name)
  values (
    new.id,
    coalesce(
      nullif(lower(trim(new.raw_user_meta_data ->> 'username')), ''),
      nullif(lower(trim(new.email)), ''),
      'user_' || replace(new.id::text, '-', '')
    ),
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(trim(new.email), ''),
      'User ' || left(new.id::text, 8)
    )
  );

  return new;
end;
$$;

-- Invites and password resets -----------------------------------------------

create table public.invite (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  display_name text not null check (length(trim(display_name)) > 0),
  roles text[] not null default array['speaker']::text[]
    check (
      cardinality(roles) > 0
      and roles <@ array['speaker', 'reviewer', 'coordinator', 'operator']::text[]
    ),
  created_by uuid not null default auth.uid() references public.profile (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  redeemed_at timestamptz,
  redeemed_by uuid references public.profile (id),
  revoked_at timestamptz
);

create table public.password_reset (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  profile_id uuid not null references public.profile (id),
  created_by uuid not null default auth.uid() references public.profile (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz
);

-- Failed and successful code attempts, so the Edge Function can rate-limit by
-- IP address. Only the service role uses it.
create table public.code_attempt (
  id bigint primary key generated always as identity,
  ip text not null,
  attempted_at timestamptz not null default now(),
  succeeded boolean not null
);

create index code_attempt_ip_attempted_at_idx on public.code_attempt (ip, attempted_at);

alter table public.invite enable row level security;
alter table public.password_reset enable row level security;
alter table public.code_attempt enable row level security;

-- Coordinators can see invites and resets (but not the code hashes), and
-- revoke them. New ones are only made by the functions below.
grant select (
  id, display_name, roles, created_by, created_at, expires_at, redeemed_at, redeemed_by,
  revoked_at
) on public.invite to authenticated;
grant update (revoked_at) on public.invite to authenticated;
grant select (
  id, profile_id, created_by, created_at, expires_at, used_at, revoked_at
) on public.password_reset to authenticated;
grant update (revoked_at) on public.password_reset to authenticated;

create policy "People managers can read invites"
on public.invite for select to authenticated
using ((select public.can_manage_people()));

create policy "People managers can revoke invites"
on public.invite for update to authenticated
using ((select public.can_manage_people()))
with check ((select public.can_manage_people()));

create policy "People managers can read password resets"
on public.password_reset for select to authenticated
using ((select public.can_manage_people()));

create policy "People managers can revoke password resets"
on public.password_reset for update to authenticated
using ((select public.can_manage_people()))
with check ((select public.can_manage_people()));

-- A new random code, formatted in groups of four (e.g. 7KQF-2MXP-...), from
-- Crockford's base 32 alphabet, which leaves out easily confused letters.
create function public.new_access_code()
returns text
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  bytes bytea := extensions.gen_random_bytes(20);
  code text := '';
begin
  for i in 0..19 loop
    if i > 0 and i % 4 = 0 then
      code := code || '-';
    end if;
    code := code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return code;
end;
$$;

-- The stored form of a code: SHA-256 of the code without dashes or spaces, in
-- upper case. The Edge Function hashes codes the same way.
create function public.hash_access_code(p_code text)
returns text
language sql
immutable
security invoker
set search_path = ''
as $$
  select encode(
    extensions.digest(upper(regexp_replace(p_code, '[\s-]', '', 'g')), 'sha256'),
    'hex'
  );
$$;

revoke execute on function public.new_access_code() from public, anon, authenticated;
revoke execute on function public.hash_access_code(text) from public, anon, authenticated;

-- Creates an invite and returns its code. The code is only ever returned
-- here; the database keeps just its hash.
create function public.create_invite(
  p_display_name text,
  p_roles text[] default array['speaker'],
  p_valid_days integer default 7
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  code text := public.new_access_code();
begin
  if not public.can_manage_people() then
    raise exception 'Only coordinators can invite people.' using errcode = '42501';
  end if;
  if p_valid_days not between 1 and 90 then
    raise exception 'Invites can be valid for 1 to 90 days.';
  end if;

  insert into public.invite (code_hash, display_name, roles, created_by, expires_at)
  values (
    public.hash_access_code(code),
    trim(p_display_name),
    p_roles,
    auth.uid(),
    now() + make_interval(days => p_valid_days)
  );
  return code;
end;
$$;

-- Creates a one-time password reset for someone and returns its code. Any
-- earlier unused reset for them is revoked.
create function public.create_password_reset(p_profile_id uuid, p_valid_hours integer default 24)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  code text := public.new_access_code();
begin
  if not public.can_manage_people() then
    raise exception 'Only coordinators can reset passwords.' using errcode = '42501';
  end if;
  if p_valid_hours not between 1 and 168 then
    raise exception 'Reset links can be valid for 1 to 168 hours.';
  end if;
  if not exists (select 1 from public.profile where id = p_profile_id) then
    raise exception 'That person doesn''t exist.';
  end if;

  update public.password_reset
  set revoked_at = now()
  where profile_id = p_profile_id and used_at is null and revoked_at is null;

  insert into public.password_reset (code_hash, profile_id, created_by, expires_at)
  values (
    public.hash_access_code(code),
    p_profile_id,
    auth.uid(),
    now() + make_interval(hours => p_valid_hours)
  );
  return code;
end;
$$;

revoke execute on function public.create_invite(text, text[], integer) from public, anon;
revoke execute on function public.create_password_reset(uuid, integer) from public, anon;
grant execute on function public.create_invite(text, text[], integer) to authenticated;
grant execute on function public.create_password_reset(uuid, integer) to authenticated;

-- The accounts Edge Function runs as the service role. New tables aren't
-- exposed to any role automatically in this project, so grant it what it uses.
grant select, insert, update on public.invite, public.password_reset to service_role;
grant select, insert on public.code_attempt to service_role;
grant select, update on public.profile to service_role;
