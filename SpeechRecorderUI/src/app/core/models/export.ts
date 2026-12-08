/**
 * Export options and results, defined by the StorageAdaptor package so the
 * storage broker and the app agree on them. Every export writes EveryVoice
 * `metadata.psv` and `clips.json` (decided 2026-12-02).
 *
 * QUESTION: PRD 6.5 also mentions "CommonVoice TSV", which isn't written --
 * see internal_documentation/implementation-plan.md open question 7.
 */
export type {
  ExportManifest,
  ExportOptions,
  ExportResult,
  PastExport,
  ReviewStatusFilter,
} from '@speech-recorder/storage-adaptor';
