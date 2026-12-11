/**
 * A single prompt a speaker can record. Mirrors a row returned by the
 * Supabase `next_prompts` function (see
 * supabase/migrations/20261028120100_create_prompt_and_clip_tables.sql).
 */
export interface Prompt {
  id: number;
  text: string;
  secondaryText: string | null;
  languageId: string;
  datasetId: string;
  categoryId: string | null;
  externalId: string | null;
  /** True when the speaker's earlier clips of this prompt were all marked invalid in review. */
  previouslyRecorded: boolean;
}

/**
 * Which prompts a speaker wants to record (PRD 5.1 step 3). A `null` id
 * means "any".
 */
export interface PromptFilter {
  languageId: string | null;
  datasetId: string | null;
  categoryId: string | null;
  randomized: boolean;
}

/** One choice in a prompt filter dropdown. */
export interface FilterOption {
  id: string;
  displayName: string;
  /** Only set for datasets: true when the dataset is retired. */
  retired?: boolean;
}

/** The choices available for each prompt filter. */
export interface PromptFilterOptions {
  languages: FilterOption[];
  datasets: FilterOption[];
  categories: FilterOption[];
}

/** A prompt read from an uploaded file, before it's saved (PRD 5.2). */
export interface NewPrompt {
  text: string;
  secondaryText: string | null;
  externalId: string | null;
}

/**
 * A batch of prompts to save, with the language, dataset, and optional
 * category they belong to. A non-null `new...` field means that reference
 * doesn't exist yet and is created first.
 */
export interface PromptUpload {
  languageId: string;
  newLanguageName: string | null;
  datasetId: string;
  newDataset: { name: string | null; source: string | null } | null;
  categoryId: string | null;
  newCategoryName: string | null;
  prompts: NewPrompt[];
  /**
   * Whether prompts whose external id is already in the dataset, with
   * different text, are updated to the file's text. Otherwise they're kept
   * as they are.
   */
  updateChanged: boolean;
}

/** An uploaded prompt whose external id is already used in the dataset. */
export interface MatchedPrompt {
  externalId: string;
  /** The active prompt's current text. */
  existing: { text: string; secondaryText: string | null };
  /** The text in the uploaded file. */
  uploaded: { text: string; secondaryText: string | null };
}

/** How an upload's prompts compare with what's already in the dataset. */
export interface UploadMatches {
  /** Same external id and same text: left as they are. */
  unchanged: MatchedPrompt[];
  /** Same external id, different text: updated if the coordinator chooses. */
  changed: MatchedPrompt[];
}

/** What an upload did, prompt by prompt. */
export interface PromptUploadResult {
  added: number;
  updated: number;
  unchanged: number;
  /** Prompts with new text that were kept as they were, because updating wasn't chosen. */
  kept: number;
}

/**
 * A prompt as shown on the Prompts page, with how it's been used. Mirrors the
 * Supabase `prompt_overview` view.
 */
export interface ManagedPrompt {
  id: number;
  text: string;
  secondaryText: string | null;
  languageId: string;
  datasetId: string;
  categoryId: string | null;
  externalId: string | null;
  createdAt: Date;
  retiredAt: Date | null;
  retiredReason: string | null;
  /** The earlier version this prompt replaced, if its text was edited. */
  replacesPromptId: number | null;
  /** The newer version that replaced this prompt, if any. */
  replacedById: number | null;
  clipCount: number;
  invalidClipCount: number;
  skipCount: number;
  suggestionCount: number;
}

/** Which prompts the Prompts page lists, and which page of them. */
export interface PromptQuery {
  search: string;
  languageId: string | null;
  datasetId: string | null;
  categoryId: string | null;
  /** 'all' leaves out earlier versions of edited prompts; 'retired' includes them. */
  status: 'active' | 'retired' | 'all';
  /** Only prompts that at least one speaker skipped. */
  skippedOnly: boolean;
  pageIndex: number;
  pageSize: number;
}

/** One page of prompts, and how many match the query in total. */
export interface PromptPage {
  prompts: ManagedPrompt[];
  total: number;
}

/** A coordinator's edit to a prompt. */
export interface PromptEdit {
  text: string;
  secondaryText: string | null;
  languageId: string;
  datasetId: string;
  categoryId: string | null;
  externalId: string | null;
}

/** Metadata to set on several prompts at once. Left-out fields aren't changed. */
export type PromptMetadataChanges = Partial<
  Pick<PromptEdit, 'languageId' | 'datasetId' | 'categoryId'>
>;

/** Why a speaker skipped a prompt, and the correction they suggested. */
export interface PromptSkipNote {
  reasons: string[];
  suggestion: string | null;
  skippedAt: Date;
}

/**
 * A dataset as shown on the Prompts page's Datasets tab. Mirrors the Supabase
 * `dataset_overview` view.
 */
export interface DatasetSummary {
  id: string;
  name: string | null;
  source: string | null;
  createdAt: Date;
  retiredAt: Date | null;
  retiredReason: string | null;
  promptCount: number;
  activePromptCount: number;
  clipCount: number;
  /** The languages its prompts use. */
  languageIds: string[];
  /** The categories its prompts use; null means some prompts have no category. */
  categoryIds: (string | null)[];
}

/**
 * Changes to one dataset. Only that dataset's prompts move between languages
 * and categories; `newLanguages` and `newCategories` are created first.
 */
export interface DatasetUpdate {
  name: string | null;
  source: string | null;
  /** Old language id to new language id, for languages that change. */
  languageMap: Record<string, string>;
  /** Old category id ("" for none) to new category id (null for none). */
  categoryMap: Record<string, string | null>;
  newLanguages: FilterOption[];
  newCategories: FilterOption[];
}
