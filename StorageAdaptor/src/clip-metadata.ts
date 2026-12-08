/*
 * The per-clip metadata file, `recordings/{promptId}/{clipId}.json`, written
 * next to each clip's audio (decided 2026-12-02, status.md §3). The storage
 * broker writes it in storage, and the device copy writes the same file on
 * the speaker's computer (2026-12-08), so both are built here.
 *
 * It imports nothing from this package, so the broker (Deno) can load it on
 * its own by its path.
 */

/** Bump when the fields in the per-clip JSON change. */
export const CLIP_METADATA_SCHEMA_VERSION = 1;

/** The prompt as the speaker saw it when recording. */
export interface PromptShown {
  id: number;
  externalId: string | null;
  text: string;
  secondaryText: string | null;
  languageId: string;
  datasetId: string;
  categoryId: string | null;
}

/** What is known about the recording itself. */
export interface ClipFacts {
  clipId: string;
  speakerId: string;
  /** ISO 8601. */
  recordedAt: string;
  durationMs: number;
  sampleRate: number;
}

/** The JSON file's contents. Field names are snake_case, for other tools. */
export interface ClipMetadata {
  schema_version: number;
  clip_id: string;
  audio_file: string;
  audio_format: string;
  prompt_id: number;
  prompt_external_id: string | null;
  text_shown: string;
  secondary_text_shown: string | null;
  language_id: string;
  dataset_id: string;
  category_id: string | null;
  speaker_id: string;
  recorded_at: string;
  duration_ms: number;
  sample_rate: number;
}

export function clipMetadata(
  clip: ClipFacts,
  prompt: PromptShown,
): ClipMetadata {
  return {
    schema_version: CLIP_METADATA_SCHEMA_VERSION,
    clip_id: clip.clipId,
    audio_file: `${clip.clipId}.wav`,
    audio_format: "WAV, 16-bit PCM, mono",
    prompt_id: prompt.id,
    prompt_external_id: prompt.externalId,
    text_shown: prompt.text,
    secondary_text_shown: prompt.secondaryText,
    language_id: prompt.languageId,
    dataset_id: prompt.datasetId,
    category_id: prompt.categoryId,
    speaker_id: clip.speakerId,
    recorded_at: clip.recordedAt,
    duration_ms: clip.durationMs,
    sample_rate: clip.sampleRate,
  };
}

/** Where a clip's files go, relative to the community's root folder. */
export function clipPaths(promptId: number | string, clipId: string) {
  const folder = `recordings/${promptId}`;
  return {
    audio: `${folder}/${clipId}.wav`,
    metadata: `${folder}/${clipId}.json`,
  };
}
