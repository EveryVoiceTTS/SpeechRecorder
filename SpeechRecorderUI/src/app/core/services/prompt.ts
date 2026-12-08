import { Service } from '@angular/core';
import type { SupabaseClient } from '@supabase/supabase-js';

import { Prompt, PromptFilter, PromptFilterOptions } from '../models/prompt';
import { injectSupabaseClientIfConfigured } from '../supabase/inject-supabase-client';
import { MOCK_FILTER_OPTIONS, mockNextPrompts } from './mock-prompts';

/** A row returned by the Supabase `next_prompts` function. */
interface NextPromptRow {
  id: number;
  text: string;
  secondary_text: string | null;
  language_id: string;
  dataset_id: string;
  category_id: string | null;
  external_id: string | null;
  previously_recorded: boolean;
}

/** A row from the `language` or `category` tables. */
interface NamedRow {
  id: string;
  display_name: string;
}

/** A row from the Supabase `recordable_prompt_groups` function. */
interface PromptGroupRow {
  language_id: string;
  dataset_id: string;
  category_id: string | null;
}

/** A row from the `dataset` table. */
interface DatasetRow {
  id: string;
  name: string | null;
  retired_at: string | null;
}

/**
 * Provides prompts for the recording queue (PRD 5.1) from Supabase, or from
 * mock data when this community doesn't use Supabase.
 */
@Service()
export class PromptService {
  private readonly supabase = injectSupabaseClientIfConfigured();

  /**
   * Up to `count` prompts for the signed-in speaker to record next.
   * `excludeIds` are prompts already in the speaker's current batch: they
   * aren't saved yet, so `next_prompts` would otherwise offer them again.
   */
  async nextPrompts(
    filter: PromptFilter,
    count: number,
    excludeIds: number[] = [],
  ): Promise<Prompt[]> {
    const prompts = this.supabase
      ? await fetchNextPrompts(this.supabase, filter, count + excludeIds.length)
      : mockNextPrompts(filter);
    return prompts.filter((prompt) => !excludeIds.includes(prompt.id)).slice(0, count);
  }

  /**
   * The filter choices on the Record page: only languages, datasets, and
   * categories with active prompts in an active dataset (decided 2026-12-08).
   * Empty ones would only lead to "no prompts left".
   */
  async recordableFilterOptions(): Promise<PromptFilterOptions> {
    if (!this.supabase) {
      return MOCK_FILTER_OPTIONS;
    }
    const [options, groups] = await Promise.all([
      this.filterOptions(),
      this.supabase.rpc('recordable_prompt_groups'),
    ]);
    if (groups.error) {
      throw new Error(`Couldn't load prompt filters: ${groups.error.message}`);
    }
    return onlyRecordable(options, groups.data as PromptGroupRow[]);
  }

  /**
   * Every language, dataset, and category, including retired datasets and
   * ones with no prompts, for coordinators and reviewers.
   */
  async filterOptions(): Promise<PromptFilterOptions> {
    if (!this.supabase) {
      return MOCK_FILTER_OPTIONS;
    }

    const [languages, datasets, categories] = await Promise.all([
      this.supabase.from('language').select('id, display_name').order('display_name'),
      this.supabase.from('dataset').select('id, name, retired_at').order('id'),
      this.supabase.from('category').select('id, display_name').order('display_name'),
    ]);
    const error = languages.error ?? datasets.error ?? categories.error;
    if (error) {
      throw new Error(`Couldn't load prompt filters: ${error.message}`);
    }

    return {
      languages: (languages.data as NamedRow[]).map(toOption),
      datasets: (datasets.data as DatasetRow[]).map((row) => ({
        id: row.id,
        displayName: row.name ?? row.id,
        retired: row.retired_at !== null,
      })),
      categories: (categories.data as NamedRow[]).map(toOption),
    };
  }
}

async function fetchNextPrompts(
  supabase: SupabaseClient,
  filter: PromptFilter,
  limit: number,
): Promise<Prompt[]> {
  const { data, error } = await supabase.rpc('next_prompts', {
    p_language_id: filter.languageId,
    p_dataset_id: filter.datasetId,
    p_category_id: filter.categoryId,
    p_limit: limit,
    p_randomize: filter.randomized,
  });
  if (error) {
    throw new Error(`Couldn't load prompts: ${error.message}`);
  }
  return (data as NextPromptRow[]).map(toPrompt);
}

function toPrompt(row: NextPromptRow): Prompt {
  return {
    id: row.id,
    text: row.text,
    secondaryText: row.secondary_text,
    languageId: row.language_id,
    datasetId: row.dataset_id,
    categoryId: row.category_id,
    externalId: row.external_id,
    previouslyRecorded: row.previously_recorded,
  };
}

function toOption(row: NamedRow) {
  return { id: row.id, displayName: row.display_name };
}

/** Leaves out the choices no active prompt in an active dataset uses. */
export function onlyRecordable(
  options: PromptFilterOptions,
  groups: PromptGroupRow[],
): PromptFilterOptions {
  const used = (ids: (string | null)[]) => {
    const set = new Set(ids);
    return (option: { id: string }) => set.has(option.id);
  };
  return {
    languages: options.languages.filter(used(groups.map((g) => g.language_id))),
    datasets: options.datasets.filter(used(groups.map((g) => g.dataset_id))),
    categories: options.categories.filter(used(groups.map((g) => g.category_id))),
  };
}
