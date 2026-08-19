-- AI-assisted: Code generated with help from GitHub Copilot
-- (model: Azure GPT 5.6 Terra) on 2026-08-19.

create table public.profile (
  id uuid primary key references auth.users (id),
  username text not null unique,
  display_name text not null,
  roles text[] not null default array['speaker']::text[],

  constraint profile_username_not_blank
    check (length(trim(username)) > 0),

  constraint profile_display_name_not_blank
    check (length(trim(display_name)) > 0),

  constraint profile_roles_supported
    check (
      cardinality(roles) > 0
      and roles <@ array['speaker', 'reviewer', 'coordinator', 'operator']::text[]
    )
);

alter table public.profile enable row level security;

grant select on public.profile to authenticated;

create policy "Authenticated users can read their own profile"
on public.profile
for select
to authenticated
using ((select auth.uid()) = id);