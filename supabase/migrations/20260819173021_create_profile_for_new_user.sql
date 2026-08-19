-- AI-assisted: Code generated with help from GitHub Copilot
-- (model: Azure GPT 5.6 Terra) on 2026-08-19.

create function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username, display_name)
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

create trigger create_profile_after_auth_user_insert
after insert on auth.users
for each row
execute function public.create_profile_for_new_user();
