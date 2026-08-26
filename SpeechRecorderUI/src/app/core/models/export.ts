/**
 * Export formats.
 *
 * QUESTION: PRD 6.5 also mentions "CommonVoice TSV", but only these two are
 * implemented anywhere in the codebase (SpeechRecorderAPI/src/types.ts) -- see
 * Docs/implementation-plan.md open question 7.
 */
export type ExportFormat = 'everyvoice' | 'json';

export interface ExportOptions {
  includeUnvalidated?: boolean;
  includeUnrecorded?: boolean;
}

export interface ExportResult {
  format: ExportFormat;
  clipCount: number;
  exportedAt: Date;
}
