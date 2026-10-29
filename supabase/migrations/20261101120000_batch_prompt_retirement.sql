-- AI-assisted: Code generated with help from Claude Code
-- (model: Claude Opus 5.5) on 2026-10-29.

-- Coordinators can retire or reactivate several prompts at once from the
-- Prompts page, with one reason for all of them. Replaces the single-prompt
-- set_prompt_retired(); the page passes one id for a single prompt.

drop function public.set_prompt_retired(integer, boolean, text);

-- Retires prompts (a reason is required) or makes them active again, and
-- returns how many changed. Prompts already in that state are left alone, and
-- a prompt replaced by an edited version is never made active again, since
-- that would leave two active versions.
--
-- Runs with elevated rights (security definer) because coordinators can't
-- update the retirement columns directly; it checks the caller's role first.
create function public.set_prompts_retired(
  p_ids integer[],
  p_retired boolean,
  p_reason text default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed integer;
begin
  if not public.can_manage_prompts() then
    raise exception 'Only coordinators can retire prompts.' using errcode = '42501';
  end if;

  if p_retired then
    if coalesce(trim(p_reason), '') = '' then
      raise exception 'A reason is needed to retire prompts.';
    end if;
    update public.prompt
    set retired_at = now(), retired_by = auth.uid(), retired_reason = trim(p_reason)
    where id = any (p_ids) and retired_at is null;
  else
    update public.prompt p
    set retired_at = null, retired_by = null, retired_reason = null
    where p.id = any (p_ids)
      and p.retired_at is not null
      and not exists (select 1 from public.prompt n where n.replaces_prompt_id = p.id);
  end if;

  get diagnostics changed = row_count;
  return changed;
end;
$$;

revoke execute on function public.set_prompts_retired(integer[], boolean, text) from public, anon;
grant execute on function public.set_prompts_retired(integer[], boolean, text) to authenticated;
