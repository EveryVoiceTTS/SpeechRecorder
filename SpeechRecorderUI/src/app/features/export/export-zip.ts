import { downloadZip, makeZip } from 'client-zip';
import { ExportZipPlan, RecordingNotFoundError } from '@speech-recorder/storage-adaptor';

/**
 * Builds an export zip in the browser (decided 2026-12-02): the metadata the
 * storage broker prepared, then each clip's audio, written in order while the
 * next few download (2026-12-08: one at a time before). Nothing is compressed;
 * WAV audio barely shrinks.
 *
 * Chrome and Edge can write the zip straight to a file as it's built, so its
 * size doesn't matter. Other browsers hold the whole zip in memory, so this is
 * limited to IN_MEMORY_ZIP_LIMIT_BYTES there.
 */

/**
 * How many clips download at once, ahead of the one being written. Each is
 * held in memory until written: at most a few megabytes, as clips are 30 s or
 * less.
 */
const CLIPS_AHEAD = 3;

/** The biggest zip built in memory, where it can't be streamed to a file. */
export const IN_MEMORY_ZIP_LIMIT_BYTES = 1024 ** 3;

type ZipAudio = ExportZipPlan['audio'][number];

/** The File System Access API's save dialog (Chrome and Edge). */
type SaveFilePicker = (options: {
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<{ createWritable(): Promise<WritableStream<Uint8Array>> }>;

function saveFilePicker(): SaveFilePicker | undefined {
  return (window as unknown as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker;
}

/** Whether this browser can write a zip to disk as it's built. */
export function canStreamToDisk(): boolean {
  return typeof saveFilePicker() === 'function';
}

/**
 * Asks where to save the zip; it must be called straight from a click. Returns
 * null if the person cancels, or if this browser can't stream to a file.
 */
export async function chooseZipFile(name: string): Promise<WritableStream<Uint8Array> | null> {
  const pick = saveFilePicker();
  if (!pick) return null;
  try {
    const file = await pick({
      suggestedName: name,
      types: [{ description: 'Zip archive', accept: { 'application/zip': ['.zip'] } }],
    });
    return await file.createWritable();
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
    throw error;
  }
}

export interface ZipCallbacks {
  /** A fresh link to a clip's audio, if the planned one no longer works. */
  freshLink(clipId: string): Promise<string>;
  /** After each clip, whether or not its audio was found. */
  onProgress(done: number, total: number): void;
}

/**
 * Writes the zip to `target`, or, without one, builds it in memory and
 * downloads it. Returns the clips whose audio wasn't in storage; they're
 * listed in the zip's `missing-audio.txt`.
 */
export async function saveZip(
  plan: ExportZipPlan,
  name: string,
  target: WritableStream<Uint8Array> | null,
  callbacks: ZipCallbacks,
): Promise<ZipAudio[]> {
  const missing: ZipAudio[] = [];
  const zip = makeZip(zipEntries(plan, missing, callbacks));
  if (target) {
    await zip.pipeTo(target);
  } else {
    downloadBlob(await new Response(zip).blob(), name);
  }
  return missing;
}

/** The zip's files in order: metadata, each clip's audio, and what's missing. */
export async function* zipEntries(
  plan: ExportZipPlan,
  missing: ZipAudio[],
  callbacks: ZipCallbacks,
) {
  const now = new Date();
  for (const file of plan.files) {
    yield { name: file.name, input: file.content, lastModified: now };
  }
  // Downloads run up to CLIPS_AHEAD clips ahead; the zip takes them in order.
  const downloads: Promise<Blob | null>[] = [];
  let started = 0;
  for (let done = 0; done < plan.audio.length;) {
    while (started < plan.audio.length && started < done + CLIPS_AHEAD) {
      const download = fetchAudio(plan.audio[started++], callbacks.freshLink).then(
        (response) => response?.blob() ?? null,
      );
      // A failure is reported when its turn comes; this stops the browser
      // also reporting it as unhandled if an earlier clip fails first.
      download.catch(() => undefined);
      downloads.push(download);
    }
    const clip = plan.audio[done];
    const audio = await downloads.shift()!;
    if (audio) {
      yield { name: clip.path, input: audio };
    } else {
      missing.push(clip);
    }
    callbacks.onProgress(++done, plan.audio.length);
  }
  if (missing.length > 0) {
    yield { name: 'missing-audio.txt', input: missingAudioText(missing), lastModified: now };
  }
}

/** The clip's audio, or null if it isn't in storage. */
async function fetchAudio(
  clip: ZipAudio,
  freshLink: (clipId: string) => Promise<string>,
): Promise<Response | null> {
  // No link means the broker didn't find the file when planning the zip.
  if (!clip.url) return null;
  const response = await fetch(clip.url);
  if (response.ok) return response;

  // Most likely the link expired during a long download: ask for a new one.
  try {
    const retry = await fetch(await freshLink(clip.clipId));
    return retry.ok ? retry : null;
  } catch (error) {
    if (error instanceof RecordingNotFoundError) return null;
    throw error;
  }
}

/**
 * Downloads a few small files (an export's metadata) as one zip, built in
 * memory.
 */
export async function downloadFilesAsZip(
  files: { name: string; url: string }[],
  name: string,
): Promise<void> {
  const entries = await Promise.all(
    files.map(async (file) => {
      const response = await fetch(file.url);
      if (!response.ok) {
        throw new Error(
          `${file.name} couldn't be fetched; the link may have expired. Export again.`,
        );
      }
      return { name: file.name, input: response };
    }),
  );
  downloadBlob(await downloadZip(entries).blob(), name);
}

function missingAudioText(missing: ZipAudio[]): string {
  return (
    "These clips' audio wasn't in storage, so they have no WAV file in this zip.\n" +
    'They are still listed in metadata.psv and clips.json.\n\n' +
    missing.map((clip) => `${clip.clipId}  (${clip.path})`).join('\n') +
    '\n'
  );
}

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Give the browser a moment to start the download before freeing the memory.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
