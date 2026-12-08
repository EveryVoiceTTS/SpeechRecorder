-- AI-assisted: Code generated with help from Claude Code
-- (model: Claude Opus 5.5) on 2026-12-08.

-- Uploading prompts that are already there, and hiding empty filter choices.

-- Re-uploading a file ---------------------------------------------------------

-- An external id is unique among a dataset's active prompts (see
-- prompt_active_external_id_unique). When an uploaded prompt's external id is
-- already used in the dataset (decided 2026-12-08):
-- - same text and secondary text: it's left as it is;
-- - different text: it's updated like an edit from the Prompts page, if the
--   coordinator chose to. A prompt that was recorded or skipped gets a new
--   version, so its recordings stay linked to the text that was read.
-- Prompts without an external id can't be matched, so they're always added.

-- The dataset's active prompts using any of these external ids, for the
-- upload preview to compare with the file.
create function public.match_uploaded_prompts(p_dataset_id varchar, p_external_ids text[])
returns table (id integer, external_id text, text text, secondary_text text)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.id, p.external_id, p.text, p.secondary_text
  from public.prompt p
  where p.dataset_id = p_dataset_id
    and p.retired_at is null
    and p.external_id = any (p_external_ids)
  order by p.id;
$$;

-- Adds uploaded prompts to a dataset, matching external ids as described
-- above. p_prompts is a JSON array of {text, secondary_text, external_id}.
-- Everything is saved or nothing is. Returns how many prompts were added,
-- updated, left unchanged, and kept as they were because updating wasn't
-- chosen.
create function public.import_prompts(
  p_language_id varchar,
  p_dataset_id varchar,
  p_category_id varchar,
  p_prompts jsonb,
  p_update_changed boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uploaded record;
  existing public.prompt;
  added integer := 0;
  updated integer := 0;
  unchanged integer := 0;
  kept integer := 0;
begin
  if not public.can_manage_prompts() then
    raise exception 'Only coordinators can add prompts.' using errcode = '42501';
  end if;

  for uploaded in
    select * from jsonb_to_recordset(p_prompts)
      as x(text text, secondary_text text, external_id text)
  loop
    existing := null;
    if uploaded.external_id is not null then
      select * into existing
      from public.prompt p
      where p.dataset_id = p_dataset_id
        and p.external_id = uploaded.external_id
        and p.retired_at is null
      for update;
    end if;

    if existing.id is null then
      insert into public.prompt (
        text, secondary_text, external_id, language_id, dataset_id, category_id
      )
      values (
        uploaded.text, uploaded.secondary_text, uploaded.external_id,
        p_language_id, p_dataset_id, p_category_id
      );
      added := added + 1;
    elsif existing.text = uploaded.text
      and existing.secondary_text is not distinct from uploaded.secondary_text then
      unchanged := unchanged + 1;
    elsif p_update_changed then
      perform public.edit_prompt(
        existing.id, uploaded.text, uploaded.secondary_text,
        p_language_id, p_dataset_id, p_category_id, uploaded.external_id
      );
      updated := updated + 1;
    else
      kept := kept + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'added', added, 'updated', updated, 'unchanged', unchanged, 'kept', kept
  );
end;
$$;

-- Filter choices on the Record page -------------------------------------------

-- The languages, datasets, and categories that have something to record:
-- each combination used by an active prompt in an active dataset. The Record
-- page hides the others (decided 2026-12-08). They're left behind when a
-- dataset's prompts move elsewhere, an upload fails after creating them, or
-- one is created by mistake, and would only lead to "no prompts left".
create function public.recordable_prompt_groups()
returns table (language_id varchar, dataset_id varchar, category_id varchar)
language sql
stable
security invoker
set search_path = ''
as $$
  select distinct p.language_id, p.dataset_id, p.category_id
  from public.prompt p
  join public.dataset d on d.id = p.dataset_id
  where p.retired_at is null and d.retired_at is null;
$$;

revoke execute on function public.match_uploaded_prompts(varchar, text[]) from public, anon;
revoke execute on function public.import_prompts(varchar, varchar, varchar, jsonb, boolean)
  from public, anon;
revoke execute on function public.recordable_prompt_groups() from public, anon;
grant execute on function public.match_uploaded_prompts(varchar, text[]) to authenticated;
grant execute on function public.import_prompts(varchar, varchar, varchar, jsonb, boolean)
  to authenticated;
grant execute on function public.recordable_prompt_groups() to authenticated;
