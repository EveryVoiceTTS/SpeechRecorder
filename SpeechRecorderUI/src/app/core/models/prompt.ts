/**
 * A single prompt a speaker can record.
 *
 * QUESTION: this mirrors the `Prompt` shape already defined in
 * `StorageAdaptor/src/types.ts`. It's duplicated here rather than imported
 * because the Angular app doesn't yet depend on the StorageAdaptor package
 * (see internal_documentation/implementation-plan.md open question 16). Once that dependency
 * is wired in, consider importing the shared type instead.
 */
export interface Prompt {
  id: string;
  text: string;
  secondary_text?: string;
  language: string;
  dataset: string;
  domain: string;
  source: string;
}

/**
 * Filters used to select the next batch of prompts for a speaker.
 *
 * Per the ADR, in the UI: languageId is selectable top-right, datasetId is
 * selectable mid-screen, and randomized/pattern are tucked into settings.
 */
export interface PromptFilter {
  languageId?: string;
  datasetId?: string;
  domain?: string;
  randomized?: boolean;
  pattern?: string;
  limit?: number;
}
