import { Service } from '@angular/core';
import type { SupabaseClient } from '@supabase/supabase-js';

import { PromptUpload } from '../models/prompt';
import { injectSupabaseClientIfConfigured } from '../supabase/inject-supabase-client';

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
   * Creates any new language, category, or dataset, then adds the prompts.
   * Resolves to the number of prompts added.
   *
   * The prompts go in as one insert, so they're all added or none are. A new
   * language, category, or dataset created before a failed prompt insert is
   * kept, and can be chosen from the list when retrying.
   */
  async importPrompts(upload: PromptUpload): Promise<number> {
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

    await insert(
      supabase,
      'prompt',
      upload.prompts.map((prompt) => ({
        text: prompt.text,
        secondary_text: prompt.secondaryText,
        external_id: prompt.externalId,
        language_id: upload.languageId,
        dataset_id: upload.datasetId,
        category_id: upload.categoryId,
      })),
    );
    return upload.prompts.length;
  }
}

async function insert(
  supabase: SupabaseClient,
  table: string,
  rows: Record<string, unknown> | Record<string, unknown>[],
): Promise<void> {
  const { error } = await supabase.from(table).insert(rows);
  if (error) {
    throw new Error(`Couldn't save to ${table}: ${error.message}`);
  }
}
