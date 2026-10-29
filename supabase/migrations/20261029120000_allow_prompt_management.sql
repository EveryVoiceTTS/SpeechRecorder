-- AI-assisted: Code generated with help from Claude Code
-- (model: Claude Opus 5.5) on 2026-10-29.

-- Coordinators and instance operators can upload prompts from the Prompt
-- Management page (PRD 5.2 Option A): adding prompts, and creating the
-- language, dataset, and category they belong to.
-- TODO: editing and retiring prompts, once the page supports it.

-- True when the signed-in user may manage prompts. Matches the Prompts
-- route's roles in SpeechRecorderUI/src/app/core/auth/authorization-policy.ts.
create function public.can_manage_prompts()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select public.has_role('coordinator') or public.has_role('operator');
$$;

revoke execute on function public.can_manage_prompts() from public, anon;
grant execute on function public.can_manage_prompts() to authenticated;

-- A dataset records who uploaded it.
alter table public.dataset alter column created_by set default auth.uid();

grant insert on public.language, public.category, public.dataset, public.prompt
  to authenticated;

create policy "Prompt managers can add languages"
on public.language for insert to authenticated
with check ((select public.can_manage_prompts()));

create policy "Prompt managers can add categories"
on public.category for insert to authenticated
with check ((select public.can_manage_prompts()));

create policy "Prompt managers can add datasets as themselves"
on public.dataset for insert to authenticated
with check ((select public.can_manage_prompts()) and created_by = (select auth.uid()));

create policy "Prompt managers can add prompts"
on public.prompt for insert to authenticated
with check ((select public.can_manage_prompts()));
