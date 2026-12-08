import { Service } from '@angular/core';
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  MatchedPrompt,
  NewPrompt,
  PromptUpload,
  PromptUploadResult,
  UploadMatches,
} from '../models/prompt';
import { injectSupabaseClientIfConfigured } from '../supabase/inject-supabase-client';

/** A row from the Supabase `match_uploaded_prompts` function. */
interface MatchRow {
  external_id: string;
  text: string;
  secondary_text: string | null;
}

/**
 * Saves uploaded prompts to Supabase (PRD 5.2 Option A). Only coordinators are
 * allowed to by the database's row-level security.
 */
@Service()
export class PromptImportService {
  private readonly supabase = injectSupabaseClientIfConfigured();

  /** Uploading needs Supabase; mock prompts can't be added to. */
  readonly available = this.supabase !== null;

  /**
   * Finds the uploaded prompts whose external id is already used by an active
   * prompt in the dataset, for the upload preview.
   */
  async matchExisting(datasetId: string, prompts: NewPrompt[]): Promise<UploadMatches> {
    const externalIds = prompts.flatMap((prompt) => prompt.externalId ?? []);
    if (!this.supabase || externalIds.length === 0) {
      return { unchanged: [], changed: [] };
    }
    const { data, error } = await this.supabase.rpc('match_uploaded_prompts', {
      p_dataset_id: datasetId,
      p_external_ids: externalIds,
    });
    if (error) {
      throw new Error(`Couldn't compare with the dataset's prompts: ${error.message}`);
    }
    return compareWithExisting(prompts, data as MatchRow[]);
  }

  /**
   * Creates any new language, category, or dataset, then adds the prompts.
   * Prompts whose external id is already in the dataset are left alone if
   * their text is the same, and updated if `upload.updateChanged` is set.
   *
   * The prompts are saved together, so they're all saved or none are. A new
   * language, category, or dataset created before a failed save is kept, and
   * can be chosen from the list when retrying.
   */
  async importPrompts(upload: PromptUpload): Promise<PromptUploadResult> {
    if (!this.supabase) {
      throw new Error('Uploading prompts needs a Supabase project.');
    }
    const supabase = this.supabase;

    if (upload.newLanguageName !== null) {
      await insert(supabase, 'language', {
        id: upload.languageId,
        display_name: upload.newLanguageName,
      });
    }
    if (upload.categoryId !== null && upload.newCategoryName !== null) {
      await insert(supabase, 'category', {
        id: upload.categoryId,
        display_name: upload.newCategoryName,
      });
    }
    if (upload.newDataset !== null) {
      await insert(supabase, 'dataset', {
        id: upload.datasetId,
        name: upload.newDataset.name,
        source: upload.newDataset.source,
      });
    }

    const { data, error } = await supabase.rpc('import_prompts', {
      p_language_id: upload.languageId,
      p_dataset_id: upload.datasetId,
      p_category_id: upload.categoryId,
      p_prompts: upload.prompts.map((prompt) => ({
        text: prompt.text,
        secondary_text: prompt.secondaryText,
        external_id: prompt.externalId,
      })),
      p_update_changed: upload.updateChanged,
    });
    if (error) {
      throw new Error(`Couldn't save the prompts: ${error.message}`);
    }
    return data as PromptUploadResult;
  }
}

/** Sorts the uploaded prompts that match an existing one into unchanged and changed. */
export function compareWithExisting(prompts: NewPrompt[], existing: MatchRow[]): UploadMatches {
  const byExternalId = new Map(existing.map((row) => [row.external_id, row]));
  const matches: UploadMatches = { unchanged: [], changed: [] };
  for (const prompt of prompts) {
    const row = prompt.externalId ? byExternalId.get(prompt.externalId) : undefined;
    if (!row || !prompt.externalId) {
      continue;
    }
    const match: MatchedPrompt = {
      externalId: prompt.externalId,
      existing: { text: row.text, secondaryText: row.secondary_text },
      uploaded: { text: prompt.text, secondaryText: prompt.secondaryText },
    };
    const same = row.text === prompt.text && row.secondary_text === prompt.secondaryText;
    (same ? matches.unchanged : matches.changed).push(match);
  }
  return matches;
}

async function insert(
  supabase: SupabaseClient,
  table: string,
  rows: Record<string, unknown>,
): Promise<void> {
  const { error } = await supabase.from(table).insert(rows);
  if (error) {
    throw new Error(`Couldn't save to ${table}: ${error.message}`);
  }
}
