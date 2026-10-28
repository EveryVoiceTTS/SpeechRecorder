-- AI-assisted: Code generated with help from Claude Code
-- (model: Claude Opus 5.5) on 2026-10-28.

-- The original trigger function inserted into `public.profiles`, but the table
-- is `public.profile` (tables are named in the singular). As written, every
-- insert into auth.users failed, so no user could be created.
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
      nullif(lower(trim(new.email)), ''),
      'user_' || replace(new.id::text, '-', '')
    ),
    coalesce(
      nullif(trim(new.email), ''),
      'User ' || left(new.id::text, 8)
    )
  );

  return new;
end;
$$;

-- Only the auth.users trigger should run this; don't expose it through the
-- Data API (/rest/v1/rpc/create_profile_for_new_user).
revoke execute on function public.create_profile_for_new_user()
  from public, anon, authenticated;
