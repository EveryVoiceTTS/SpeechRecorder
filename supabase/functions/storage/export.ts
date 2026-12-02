// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-12-02.

/**
 * Exports and daily snapshots (decided 2026-12-02; see the ADR-001 amendment).
 * Both write metadata only: they point at the audio already in
 * `recordings/{prompt_id}/{clip_id}.wav` instead of copying it.
 *
 * - An export (`exports/<time>/`) is what a coordinator asks for on the Export
 *   page: EveryVoice `metadata.psv`, `clips.json`, `people.json`, `README.txt`.
 * - A snapshot (`metadata/snapshot-<date>/`) is written every day, so the
 *   storage keeps a recent copy of everything that lives only in the database:
 *   every clip with its review, the prompts, datasets, languages, categories,
 *   and the speaker id -> display name mapping. The last 30 are kept.
 */

import type { SupabaseClient } from "npm:@supabase/supabase-js@2.112.3";

export type ReviewFilter = "valid" | "invalid" | "unreviewed";

export interface ExportFilters {
  statuses: ReviewFilter[];
  languageIds: string[] | null;
  datasetIds: string[] | null;
  speakerIds: string[] | null;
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

/** Where the broker writes: a bucket and the community's folder in it. */
export interface StorageRoot {
  admin: SupabaseClient;
  bucket: string;
  prefix: string;
}

const SNAPSHOTS_KEPT = 30;
/** PostgREST returns at most this many rows per request by default. */
const PAGE_SIZE = 1000;

/** Writes an export; returns its folder (relative to the root) and file names. */
export async function writeExport(
  root: StorageRoot,
  filters: ExportFilters,
  now: Date,
): Promise<{ folder: string; clipCount: number; files: string[] }> {
  const rows = await exportRows(root.admin, filters);
  const folder = `exports/${now.toISOString().replace(/[:.]/g, "-")}`;
  if (rows.length === 0) {
    return { folder, clipCount: 0, files: [] };
  }

  const files: Record<string, string> = {
    "metadata.psv": everyVoicePsv(rows),
    "clips.json": json(rows.map(clipJson)),
    "people.json": json(await people(root.admin, rows)),
    "README.txt": exportReadme(filters, rows.length, now),
  };
  await writeFiles(root, folder, files);
  await writeRootReadme(root);
  return { folder, clipCount: rows.length, files: Object.keys(files) };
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
  });
  const folder = `metadata/snapshot-${now.toISOString().slice(0, 10)}`;
  await writeFiles(root, folder, {
    "clips.json": json(rows.map(clipJson)),
    "people.json": json(await people(root.admin, rows)),
    "prompts.json": json(await allRows(root.admin, "prompt")),
    "datasets.json": json(await allRows(root.admin, "dataset")),
    "languages.json": json(await allRows(root.admin, "language")),
    "categories.json": json(await allRows(root.admin, "category")),
  });
  await writeRootReadme(root);
  await deleteOldSnapshots(root, now);
  return { folder, clipCount: rows.length };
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

/** Display names for everyone who recorded or reviewed one of these clips. */
async function people(admin: SupabaseClient, rows: ExportRow[]) {
  const ids = [
    ...new Set(
      rows.flatMap((row) =>
        row.reviewer_id ? [row.speaker_id, row.reviewer_id] : [row.speaker_id],
      ),
    ),
  ];
  const names: { id: string; display_name: string }[] = [];
  for (let i = 0; i < ids.length; i += PAGE_SIZE) {
    const { data, error } = await admin
      .from("profile")
      .select("id, display_name")
      .in("id", ids.slice(i, i + PAGE_SIZE));
    if (error) throw error;
    names.push(...data);
  }
  return names;
}

/**
 * EveryVoice's metadata file, with the columns of the team's example
 * (StorageAdaptor/mock/exportExamples.ts). `basename` is the audio's path from
 * the storage root without `.wav`, so EveryVoice's audio folder is that root.
 *
 * QUESTION: does EveryVoice accept basenames with folders in them
 * (`recordings/12/<clip id>`)? If not, the export needs flat audio names.
 */
function everyVoicePsv(rows: ExportRow[]): string {
  const header =
    "basename|raw_text|speaker|id|text|language|dataset|domain|source";
  const lines = rows.map((row) =>
    [
      row.storage_path.replace(/\.wav$/, ""),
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

function clipJson(row: ExportRow) {
  return { ...row, audio_file: row.storage_path };
}

function exportReadme(
  filters: ExportFilters,
  count: number,
  now: Date,
): string {
  const list = (values: string[] | null) =>
    values ? values.join(", ") : "all";
  return `Speech Recorder export, created ${now.toISOString()}

${count} clips. Review status: ${filters.statuses.join(", ")}.
Languages: ${list(filters.languageIds)}. Datasets: ${list(filters.datasetIds)}.
Speakers: ${list(filters.speakerIds)}.

The audio isn't copied here. Each clip's audio is in the storage root, at the
path given by "basename" (plus ".wav") in metadata.psv, or "audio_file" in
clips.json.

- metadata.psv: EveryVoice metadata. "raw_text" is the text the speaker was
  shown; "text" is what they said (a reviewer's correction, if any).
- clips.json: every field for each clip, including its review.
- people.json: speaker and reviewer ids with their display names.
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
  Exports made from the app's Export page (see the README.txt inside each).

Speakers are identified by an id; people.json maps ids to display names.
`,
  });
}

async function deleteOldSnapshots(root: StorageRoot, now: Date): Promise<void> {
  const oldest = new Date(now.getTime() - SNAPSHOTS_KEPT * 24 * 3600 * 1000)
    .toISOString()
    .slice(0, 10);
  const storage = root.admin.storage.from(root.bucket);
  const { data: entries, error } = await storage.list(
    `${root.prefix}/metadata`,
    {
      limit: 1000,
    },
  );
  if (error) throw error;

  for (const entry of entries ?? []) {
    const date = /^snapshot-(\d{4}-\d{2}-\d{2})$/.exec(entry.name)?.[1];
    if (!date || date >= oldest) continue;
    const folder = `${root.prefix}/metadata/${entry.name}`;
    const { data: files, error: listError } = await storage.list(folder);
    if (listError) throw listError;
    if (files?.length) {
      const { error: removeError } = await storage.remove(
        files.map((file) => `${folder}/${file.name}`),
      );
      if (removeError) throw removeError;
    }
  }
}

async function writeFiles(
  root: StorageRoot,
  folder: string,
  files: Record<string, string>,
): Promise<void> {
  const base = folder ? `${root.prefix}/${folder}` : root.prefix;
  await Promise.all(
    Object.entries(files).map(async ([name, content]) => {
      const { error } = await root.admin.storage
        .from(root.bucket)
        .upload(`${base}/${name}`, content, {
          contentType: name.endsWith(".json")
            ? "application/json"
            : "text/plain; charset=utf-8",
          upsert: true,
        });
      if (error) throw error;
    }),
  );
}

function json(value: unknown): string {
  return JSON.stringify(value, null, 2);
}
