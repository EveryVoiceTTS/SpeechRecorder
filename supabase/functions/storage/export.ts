// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-12-02.

/**
 * Exports and daily snapshots (decided 2026-12-02; see the ADR-001 amendment).
 *
 * - An export is what a coordinator asks for on the Export page. Its metadata
 *   (EveryVoice `metadata.psv`, `clips.json`, `people.json`, `export.json`,
 *   `README.txt`) is always written to `exports/<time>/` in storage, as a log
 *   of who exported what and when. It points at the audio already in
 *   `recordings/{prompt_id}/{clip_id}.wav` instead of copying it.
 * - If the coordinator asked for a zip, the reply also carries a "zip plan":
 *   the same metadata laid out for the zip, and a link to each clip's audio.
 *   The browser downloads the audio and builds the zip itself, so its size
 *   isn't limited by this function's time and memory limits.
 * - A snapshot (`metadata/snapshot-<date>/`) is written every day, so the
 *   storage keeps a recent copy of everything that lives only in the database:
 *   every clip with its review, the prompts, datasets, languages, categories,
 *   and the speaker id -> display name mapping. The last 30 are kept.
 */

import type { SupabaseClient } from "npm:@supabase/supabase-js@2.112.3";

import type { StorageBackend } from "./backends/backend.ts";

export type ReviewFilter = "valid" | "invalid" | "unreviewed";

/**
 * Where a zip puts the audio:
 * - nested: as in storage, `recordings/<prompt id>/<clip id>.wav`;
 * - flat: all in `wavs/<clip id>.wav`.
 */
export type ZipLayout = "nested" | "flat";

export interface ExportFilters {
  statuses: ReviewFilter[];
  languageIds: string[] | null;
  datasetIds: string[] | null;
  speakerIds: string[] | null;
  /** Instants (ISO 8601); `recordedBefore` is exclusive. */
  recordedFrom: string | null;
  recordedBefore: string | null;
}

export interface ExportRequest {
  filters: ExportFilters;
  /** Prepare a zip with this layout, or null for the storage log only. */
  zipLayout: ZipLayout | null;
}

export interface Person {
  id: string;
  display_name: string;
}

/** What the browser needs to build the zip. */
export interface ZipPlan {
  layout: ZipLayout;
  /** Metadata files, laid out to match the audio. */
  files: { name: string; content: string }[];
  /** `url` is null when the audio isn't in storage. */
  audio: { clipId: string; path: string; url: string | null }[];
  /** From each clip's duration and sample rate (16-bit mono WAV). */
  estimatedBytes: number;
}

/** One row of `export_clips()`. */
interface ExportRow {
  clip_id: string;
  storage_path: string;
  prompt_id: number;
  prompt_external_id: string | null;
  text_recorded: string;
  export_text: string;
  language_id: string;
  dataset_id: string;
  dataset_source: string | null;
  category_id: string | null;
  speaker_id: string;
  recorded_at: string;
  duration_ms: number;
  sample_rate: number;
  review_status: string | null;
  review_reason: string | null;
  corrected_text: string | null;
  reviewer_id: string | null;
  reviewed_at: string | null;
}

/** `export.json`: who exported what, and when. */
interface Manifest {
  created_at: string;
  initiated_by: Person;
  clip_count: number;
  /**
   * How many clips there are at each sample rate (Hz), highest first (added
   * 2026-12-09). Recordings are saved below the community's rate when a
   * microphone can't reach it, so a dataset can mix rates.
   */
  sample_rates: SampleRateCount[];
  storage_folder: string;
  zip_layout: ZipLayout | null;
  filters: {
    review_statuses: ReviewFilter[];
    language_ids: string[] | null;
    dataset_ids: string[] | null;
    speaker_ids: string[] | null;
    recorded_from: string | null;
    recorded_before: string | null;
  };
}

export interface SampleRateCount {
  sample_rate: number;
  clip_count: number;
}

/** What exports need: the database (as the service role) and the storage. */
export interface StorageRoot {
  admin: SupabaseClient;
  storage: StorageBackend;
}

const SNAPSHOTS_KEPT = 30;
/** PostgREST returns at most this many rows per request by default. */
const PAGE_SIZE = 1000;
/**
 * How long a zip's audio links work. If one expires during a long download,
 * the browser asks for a fresh link for that clip.
 */
const ZIP_LINK_SECONDS = 3600;
const WAV_HEADER_BYTES = 44;

/**
 * Writes an export's metadata to storage and, if asked, plans its zip.
 * Returns the folder (relative to the root) and the names of the files written.
 */
export async function writeExport(
  root: StorageRoot,
  request: ExportRequest,
  initiator: Person,
  now: Date,
): Promise<{
  folder: string;
  clipCount: number;
  sampleRates: SampleRateCount[];
  files: string[];
  zip?: ZipPlan;
}> {
  const rows = await exportRows(root.admin, request.filters);
  const folder = `exports/${now.toISOString().replace(/[:.]/g, "-")}`;
  if (rows.length === 0) {
    return { folder, clipCount: 0, sampleRates: [], files: [] };
  }

  const people = await peopleFor(root.admin, rows, initiator);
  const manifest = exportManifest(request, initiator, rows, now, folder);

  // The log in storage points at the stored audio, which is laid out "nested".
  const log = metadataFiles(rows, people, manifest, "nested", "storage");
  await writeFiles(root, folder, log);
  await writeRootReadme(root);

  const result = {
    folder,
    clipCount: rows.length,
    sampleRates: manifest.sample_rates,
    files: Object.keys(log),
  };
  if (!request.zipLayout) {
    return result;
  }
  const layout = request.zipLayout;
  const zipFiles = metadataFiles(rows, people, manifest, layout, "zip");
  return {
    ...result,
    zip: {
      layout,
      files: Object.entries(zipFiles).map(([name, content]) => ({
        name,
        content,
      })),
      audio: await audioLinks(root, rows, layout),
      estimatedBytes: rows.reduce((sum, row) => sum + wavBytes(row), 0),
    },
  };
}

/** Writes today's snapshot and deletes snapshots older than 30 days. */
export async function writeSnapshot(
  root: StorageRoot,
  now: Date,
): Promise<{ folder: string; clipCount: number }> {
  const rows = await exportRows(root.admin, {
    statuses: ["valid", "invalid", "unreviewed"],
    languageIds: null,
    datasetIds: null,
    speakerIds: null,
    recordedFrom: null,
    recordedBefore: null,
  });
  const folder = `metadata/snapshot-${now.toISOString().slice(0, 10)}`;
  await writeFiles(root, folder, {
    "clips.json": json(rows.map((row) => clipJson(row, "nested"))),
    "people.json": json(await peopleFor(root.admin, rows)),
    "prompts.json": json(await allRows(root.admin, "prompt")),
    "datasets.json": json(await allRows(root.admin, "dataset")),
    "languages.json": json(await allRows(root.admin, "language")),
    "categories.json": json(await allRows(root.admin, "category")),
  });
  await writeRootReadme(root);
  await deleteOldSnapshots(root, now);
  return { folder, clipCount: rows.length };
}

/** The files `metadataFiles` writes, in the order they're listed. */
export const EXPORT_FILE_NAMES = [
  "metadata.psv",
  "clips.json",
  "people.json",
  "export.json",
  "README.txt",
];

/** The files describing an export, for the storage log or for a zip. */
function metadataFiles(
  rows: ExportRow[],
  people: Person[],
  manifest: Manifest,
  layout: ZipLayout,
  destination: "storage" | "zip",
): Record<string, string> {
  return {
    "metadata.psv": everyVoicePsv(rows, layout),
    "clips.json": json(rows.map((row) => clipJson(row, layout))),
    "people.json": json(people),
    "export.json": json(manifest),
    "README.txt": exportReadme(manifest, layout, destination),
  };
}

/** How many clips there are at each sample rate, highest rate first. */
export function countBySampleRate(
  rows: { sample_rate: number }[],
): SampleRateCount[] {
  const counts = new Map<number, number>();
  for (const row of rows) {
    counts.set(row.sample_rate, (counts.get(row.sample_rate) ?? 0) + 1);
  }
  return [...counts]
    .sort(([a], [b]) => b - a)
    .map(([sample_rate, clip_count]) => ({ sample_rate, clip_count }));
}

function exportManifest(
  request: ExportRequest,
  initiator: Person,
  rows: ExportRow[],
  now: Date,
  folder: string,
): Manifest {
  const { filters } = request;
  return {
    created_at: now.toISOString(),
    initiated_by: initiator,
    clip_count: rows.length,
    sample_rates: countBySampleRate(rows),
    storage_folder: folder,
    zip_layout: request.zipLayout,
    filters: {
      review_statuses: filters.statuses,
      language_ids: filters.languageIds,
      dataset_ids: filters.datasetIds,
      speaker_ids: filters.speakerIds,
      recorded_from: filters.recordedFrom,
      recorded_before: filters.recordedBefore,
    },
  };
}

async function exportRows(
  admin: SupabaseClient,
  filters: ExportFilters,
): Promise<ExportRow[]> {
  const rows: ExportRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .rpc("export_clips", {
        p_statuses: filters.statuses,
        p_language_ids: filters.languageIds,
        p_dataset_ids: filters.datasetIds,
        p_speaker_ids: filters.speakerIds,
        p_recorded_from: filters.recordedFrom,
        p_recorded_before: filters.recordedBefore,
      })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data as ExportRow[]));
    if (data.length < PAGE_SIZE) return rows;
  }
}

async function allRows(admin: SupabaseClient, table: string) {
  const rows: unknown[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from(table)
      .select("*")
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

/**
 * Display names for everyone who recorded or reviewed one of these clips, and
 * for whoever made the export.
 */
async function peopleFor(
  admin: SupabaseClient,
  rows: ExportRow[],
  initiator?: Person,
): Promise<Person[]> {
  const ids = new Set<string>(initiator ? [initiator.id] : []);
  for (const row of rows) {
    ids.add(row.speaker_id);
    if (row.reviewer_id) ids.add(row.reviewer_id);
  }
  const all = [...ids];
  const names: Person[] = [];
  for (let i = 0; i < all.length; i += PAGE_SIZE) {
    const { data, error } = await admin
      .from("profile")
      .select("id, display_name")
      .in("id", all.slice(i, i + PAGE_SIZE));
    if (error) throw error;
    names.push(...data);
  }
  return names;
}

/** Where a clip's audio is, from the root of the storage or the zip. */
function audioPath(row: ExportRow, layout: ZipLayout): string {
  return layout === "flat" ? `wavs/${row.clip_id}.wav` : row.storage_path;
}

/**
 * EveryVoice's metadata file, with the columns of the team's example
 * (StorageAdaptor/mock/exportExamples.ts). `basename` is relative to the audio
 * folder, without `.wav`: for the nested layout that folder is the root (so
 * basenames are `recordings/12/<clip id>`); for the flat one it is `wavs/`.
 */
function everyVoicePsv(rows: ExportRow[], layout: ZipLayout): string {
  const header =
    "basename|raw_text|speaker|id|text|language|dataset|domain|source";
  const lines = rows.map((row) =>
    [
      layout === "flat" ? row.clip_id : row.storage_path.replace(/\.wav$/, ""),
      row.text_recorded,
      row.speaker_id,
      row.prompt_id,
      row.export_text,
      row.language_id,
      row.dataset_id,
      row.category_id ?? "",
      row.dataset_source ?? "",
    ]
      // A "|" or a line break inside a value would break the file.
      .map((value) => String(value).replace(/[|\r\n]+/g, " "))
      .join("|"),
  );
  return [header, ...lines].join("\n") + "\n";
}

function clipJson(row: ExportRow, layout: ZipLayout) {
  return { ...row, audio_file: audioPath(row, layout) };
}

/** "48000 Hz (100 clips), 44100 Hz (20 clips)", for the README. */
function sampleRateList(counts: SampleRateCount[]): string {
  return counts
    .map(
      ({ sample_rate, clip_count }) =>
        `${sample_rate} Hz (${clip_count} ${clip_count === 1 ? "clip" : "clips"})`,
    )
    .join(", ");
}

function exportReadme(
  manifest: Manifest,
  layout: ZipLayout,
  destination: "storage" | "zip",
): string {
  const { filters, initiated_by: who } = manifest;
  const list = (values: string[] | null) =>
    values ? values.join(", ") : "all";
  const range =
    filters.recorded_from || filters.recorded_before
      ? `from ${filters.recorded_from ?? "the start"} until (not including) ${filters.recorded_before ?? "now"}`
      : "any time";

  let audio: string;
  if (destination === "storage") {
    audio = `The audio isn't copied here. Each clip's audio is in the storage root, at the
path given by "basename" (plus ".wav") in metadata.psv, or "audio_file" in
clips.json.`;
    if (manifest.zip_layout) {
      audio += `\nA zip download (${manifest.zip_layout} layout) was prepared with the same clips.`;
    }
  } else if (layout === "flat") {
    audio = `The audio is in wavs/<clip id>.wav. In metadata.psv, "basename" is relative
to the wavs/ folder.`;
  } else {
    audio = `The audio is in recordings/<prompt id>/<clip id>.wav, as in storage. In
metadata.psv, "basename" is relative to this folder.`;
  }

  const missingNote =
    destination === "zip"
      ? `\n- missing-audio.txt (only if needed): clips whose audio wasn't in storage,
  so they have no WAV file here.`
      : "";

  return `Speech Recorder export, created ${manifest.created_at}
by ${who.display_name} (${who.id}).

${manifest.clip_count} clips. Review status: ${filters.review_statuses.join(", ")}.
Sample rates: ${sampleRateList(manifest.sample_rates)}.
Languages: ${list(filters.language_ids)}. Datasets: ${list(filters.dataset_ids)}.
Speakers: ${list(filters.speaker_ids)}. Recorded: ${range}.

${audio}

- metadata.psv: EveryVoice metadata. "raw_text" is the text the speaker was
  shown; "text" is what they said (a reviewer's correction, if any).
- clips.json: every field for each clip, including its review.
- people.json: ids of the speakers, reviewers and exporter, with display names.
- export.json: who made this export, when, and with which choices.${missingNote}
`;
}

/** Describes the whole storage folder, for anyone who finds it without this app. */
async function writeRootReadme(root: StorageRoot): Promise<void> {
  await writeFiles(root, "", {
    "README.txt": `Speech Recorder storage

recordings/<prompt id>/<clip id>.wav
  One recording: WAV, 16-bit PCM, mono.
recordings/<prompt id>/<clip id>.json
  What was recorded, written before the audio: the prompt text shown, its
  language, dataset and category, the speaker's id, when, and the audio format.
metadata/snapshot-<date>/
  A daily copy of what lives only in the app's database: every clip with its
  review (clips.json), the prompts, datasets, languages and categories, and
  the speaker and reviewer display names (people.json). The last ${SNAPSHOTS_KEPT} are kept.
exports/<time>/
  A log of each export made from the app's Export page: its metadata, and who
  made it (see the README.txt inside each).

Speakers are identified by an id; people.json maps ids to display names.
`,
  });
}

/** Short-lived links to each clip's audio, for the browser to put in the zip. */
async function audioLinks(
  root: StorageRoot,
  rows: ExportRow[],
  layout: ZipLayout,
): Promise<ZipPlan["audio"]> {
  const links = await root.storage.readLinks(
    rows.map((row) => row.storage_path),
    ZIP_LINK_SECONDS,
  );
  return rows.map((row) => ({
    clipId: row.clip_id,
    path: audioPath(row, layout),
    url: links.get(row.storage_path) ?? null,
  }));
}

function wavBytes(row: ExportRow): number {
  const samples = Math.round((row.duration_ms / 1000) * row.sample_rate);
  return WAV_HEADER_BYTES + samples * 2;
}

async function deleteOldSnapshots(root: StorageRoot, now: Date): Promise<void> {
  const oldest = new Date(now.getTime() - SNAPSHOTS_KEPT * 24 * 3600 * 1000)
    .toISOString()
    .slice(0, 10);
  for (const name of await root.storage.list("metadata")) {
    const date = /^snapshot-(\d{4}-\d{2}-\d{2})$/.exec(name)?.[1];
    if (!date || date >= oldest) continue;
    const folder = `metadata/${name}`;
    const files = await root.storage.list(folder);
    await root.storage.remove(files.map((file) => `${folder}/${file}`));
  }
}

async function writeFiles(
  root: StorageRoot,
  folder: string,
  files: Record<string, string>,
): Promise<void> {
  await Promise.all(
    Object.entries(files).map(([name, content]) =>
      root.storage.writeText(
        folder ? `${folder}/${name}` : name,
        content,
        name.endsWith(".json")
          ? "application/json"
          : "text/plain; charset=utf-8",
      ),
    ),
  );
}

function json(value: unknown): string {
  return JSON.stringify(value, null, 2);
}
