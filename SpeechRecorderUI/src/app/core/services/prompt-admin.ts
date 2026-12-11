import { Service } from '@angular/core';
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  DatasetSummary,
  DatasetUpdate,
  FilterOption,
  ManagedPrompt,
  PromptEdit,
  PromptMetadataChanges,
  PromptPage,
  PromptQuery,
  PromptSkipNote,
} from '../models/prompt';
import { injectSupabaseClientIfConfigured } from '../supabase/inject-supabase-client';

/** A row from the Supabase `prompt_overview` view. */
interface PromptOverviewRow {
  id: number;
  text: string;
  secondary_text: string | null;
  language_id: string;
  dataset_id: string;
  category_id: string | null;
  external_id: string | null;
  created_at: string;
  retired_at: string | null;
  retired_reason: string | null;
  replaces_prompt_id: number | null;
  replaced_by_id: number | null;
  clip_count: number;
  invalid_clip_count: number;
  skip_count: number;
  suggestion_count: number;
}

/** A row from the Supabase `dataset_overview` view. */
interface DatasetOverviewRow {
  id: string;
  name: string | null;
  source: string | null;
  created_at: string;
  retired_at: string | null;
  retired_reason: string | null;
  prompt_count: number;
  active_prompt_count: number;
  clip_count: number;
  language_ids: string[];
  category_ids: (string | null)[];
}

/** A row from the `prompt_skip_record` table. */
interface SkipRow {
  skip_reason: string[] | null;
  suggestion: string | null;
  created_at: string;
}

/**
 * Lists and edits existing prompts for coordinators. Text changes and
 * retirement go through database functions, which decide whether an edit
 * happens in place or creates a new version (see
 * supabase/migrations/20261030120000_prompt_editing.sql).
 */
@Service()
export class PromptAdminService {
  private readonly supabase = injectSupabaseClientIfConfigured();

  /** Editing needs Supabase; mock prompts can't be changed. */
  readonly available = this.supabase !== null;

  async listPrompts(query: PromptQuery): Promise<PromptPage> {
    let request = this.client().from('prompt_overview').select('*', { count: 'exact' });

    if (query.status === 'active') {
      request = request.is('retired_at', null);
    } else if (query.status === 'retired') {
      request = request.not('retired_at', 'is', null);
    } else {
      // One row per prompt: earlier versions of edited prompts are under
      // Retired, and in the current version's history.
      request = request.is('replaced_by_id', null);
    }
    if (query.skippedOnly) {
      request = request.gt('skip_count', 0);
    }
    if (query.languageId) {
      request = request.eq('language_id', query.languageId);
    }
    if (query.datasetId) {
      request = request.eq('dataset_id', query.datasetId);
    }
    if (query.categoryId) {
      request = request.eq('category_id', query.categoryId);
    }
    const search = query.search.trim();
    if (search) {
      // Escape LIKE wildcards so they match literally.
      request = request.ilike('text', `%${search.replace(/[\\%_]/g, '\\$&')}%`);
    }

    const from = query.pageIndex * query.pageSize;
    const { data, count, error } = await request
      .order('id', { ascending: false })
      .range(from, from + query.pageSize - 1);
    if (error) {
      throw new Error(`Couldn't load prompts: ${error.message}`);
    }
    return { prompts: (data as PromptOverviewRow[]).map(toManagedPrompt), total: count ?? 0 };
  }

  /**
   * Saves an edit. Resolves to the id of the prompt that holds it, and whether
   * that's a new version (the text of a recorded or skipped prompt changed).
   */
  async editPrompt(id: number, edit: PromptEdit): Promise<{ id: number; replaced: boolean }> {
    const { data, error } = await this.client().rpc('edit_prompt', {
      p_id: id,
      p_text: edit.text,
      p_secondary_text: edit.secondaryText,
      p_language_id: edit.languageId,
      p_dataset_id: edit.datasetId,
      p_category_id: edit.categoryId,
      p_external_id: edit.externalId,
    });
    if (error) {
      throw new Error(`Couldn't save the prompt: ${error.message}`);
    }
    const savedId = data as number;
    return { id: savedId, replaced: savedId !== id };
  }

  /**
   * Retires prompts with one reason (required), or makes them active again.
   * Resolves to how many changed: prompts already in that state are skipped,
   * and so are prompts replaced by an edited version when reactivating.
   */
  async setRetired(ids: number[], retired: boolean, reason: string | null = null): Promise<number> {
    const { data, error } = await this.client().rpc('set_prompts_retired', {
      p_ids: ids,
      p_retired: retired,
      p_reason: reason,
    });
    if (error) {
      throw new Error(error.message);
    }
    return data as number;
  }

  /** Sets metadata on several prompts at once. Resolves to how many changed. */
  async bulkUpdate(ids: number[], changes: PromptMetadataChanges): Promise<number> {
    const columns: Record<string, string | null> = {};
    if (changes.languageId !== undefined) {
      columns['language_id'] = changes.languageId;
    }
    if (changes.datasetId !== undefined) {
      columns['dataset_id'] = changes.datasetId;
    }
    if (changes.categoryId !== undefined) {
      columns['category_id'] = changes.categoryId;
    }

    const { data, error } = await this.client()
      .from('prompt')
      .update(columns)
      .in('id', ids)
      .select('id');
    if (error) {
      throw new Error(`Couldn't update the prompts: ${error.message}`);
    }
    return data.length;
  }

  /** Every skip of a prompt, newest first. */
  async skipsFor(promptId: number): Promise<PromptSkipNote[]> {
    const { data, error } = await this.client()
      .from('prompt_skip_record')
      .select('skip_reason, suggestion, created_at')
      .eq('prompt_id', promptId)
      .order('created_at', { ascending: false });
    if (error) {
      throw new Error(`Couldn't load skips: ${error.message}`);
    }
    return (data as SkipRow[]).map((row) => ({
      reasons: row.skip_reason ?? [],
      suggestion: row.suggestion,
      skippedAt: new Date(row.created_at),
    }));
  }

  /** Every version of a prompt, oldest first. */
  async history(promptId: number): Promise<ManagedPrompt[]> {
    const { data, error } = await this.client().rpc('prompt_history', { p_id: promptId });
    if (error) {
      throw new Error(`Couldn't load the history: ${error.message}`);
    }
    return (data as PromptOverviewRow[]).map(toManagedPrompt);
  }

  /** Every dataset, with what's in it. */
  async listDatasets(): Promise<DatasetSummary[]> {
    const { data, error } = await this.client().from('dataset_overview').select('*').order('id');
    if (error) {
      throw new Error(`Couldn't load datasets: ${error.message}`);
    }
    return (data as DatasetOverviewRow[]).map(toDatasetSummary);
  }

  /**
   * Retires datasets (a reason is required) or makes them active again.
   * Resolves to how many changed.
   */
  async setDatasetsRetired(
    ids: string[],
    retired: boolean,
    reason: string | null = null,
  ): Promise<number> {
    const { data, error } = await this.client().rpc('set_datasets_retired', {
      p_ids: ids,
      p_retired: retired,
      p_reason: reason,
    });
    if (error) {
      throw new Error(error.message);
    }
    return data as number;
  }

  /**
   * Saves changes to one dataset: creates any new languages and categories,
   * then renames the dataset and moves its prompts in one database call.
   *
   * A new language or category created before a failed update is kept, and
   * can be chosen from the list when retrying.
   */
  async updateDataset(id: string, update: DatasetUpdate): Promise<void> {
    const supabase = this.client();
    await insertNamed(supabase, 'language', update.newLanguages);
    await insertNamed(supabase, 'category', update.newCategories);

    const { error } = await supabase.rpc('update_dataset', {
      p_id: id,
      p_name: update.name,
      p_source: update.source,
      p_language_map: update.languageMap,
      p_category_map: update.categoryMap,
    });
    if (error) {
      throw new Error(`Couldn't save the dataset: ${error.message}`);
    }
  }

  private client(): SupabaseClient {
    if (!this.supabase) {
      throw new Error('Editing prompts needs a Supabase project.');
    }
    return this.supabase;
  }
}

/** Adds languages or categories (both have an id and a display name). */
async function insertNamed(
  supabase: SupabaseClient,
  table: 'language' | 'category',
  options: FilterOption[],
): Promise<void> {
  if (options.length === 0) {
    return;
  }
  const { error } = await supabase
    .from(table)
    .insert(options.map((option) => ({ id: option.id, display_name: option.displayName })));
  if (error) {
    throw new Error(`Couldn't add the new ${table}: ${error.message}`);
  }
}

function toDatasetSummary(row: DatasetOverviewRow): DatasetSummary {
  return {
    id: row.id,
    name: row.name,
    source: row.source,
    createdAt: new Date(row.created_at),
    retiredAt: row.retired_at ? new Date(row.retired_at) : null,
    retiredReason: row.retired_reason,
    promptCount: row.prompt_count,
    activePromptCount: row.active_prompt_count,
    clipCount: row.clip_count,
    languageIds: row.language_ids,
    categoryIds: row.category_ids,
  };
}

function toManagedPrompt(row: PromptOverviewRow): ManagedPrompt {
  return {
    id: row.id,
    text: row.text,
    secondaryText: row.secondary_text,
    languageId: row.language_id,
    datasetId: row.dataset_id,
    categoryId: row.category_id,
    externalId: row.external_id,
    createdAt: new Date(row.created_at),
    retiredAt: row.retired_at ? new Date(row.retired_at) : null,
    retiredReason: row.retired_reason,
    replacesPromptId: row.replaces_prompt_id,
    replacedById: row.replaced_by_id,
    clipCount: row.clip_count,
    invalidClipCount: row.invalid_clip_count,
    skipCount: row.skip_count,
    suggestionCount: row.suggestion_count,
  };
}
