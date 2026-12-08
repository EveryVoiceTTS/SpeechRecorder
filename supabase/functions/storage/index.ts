// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-12-02.

/**
 * The storage broker (decided 2026-12-02; see internal_documentation/status.md §3).
 *
 * The browser never holds storage credentials. It asks this function, which
 * checks the caller's Supabase session and role, and hands back a short-lived
 * link to upload or play one clip. Runs with the service-role key.
 *
 * Deploy with `supabase functions deploy storage --use-api`, after setting
 * `supabase secrets set STORAGE_BACKEND=<kind> STORAGE_PREFIX=<root folder>`
 * and the backend's own secrets (see `backends/`). These secrets, not the
 * public community-config.yaml, decide where recordings go.
 *
 * Actions (POST JSON with an `action` field):
 * - upload:   { clips: ClipFacts[] } -- active speakers. For each clip, writes
 *             `{prefix}/recordings/{promptId}/{clipId}.json` (the archival
 *             metadata) FIRST, then returns a signed PUT link for the `.wav`
 *             next to it, so audio is never stored without its metadata.
 * - download: { clipId } -- reviewers and coordinators. Returns a signed GET
 *             link to the clip's audio, valid for a few minutes.
 * - health:   {} -- any active signed-in user. Checks the bucket is reachable.
 * - export:   { filters } -- coordinators. Writes an export's metadata to
 *             `exports/<time>/` (a log, naming who made it) and returns
 *             short-lived links to its files. With `filters.zipLayout`, also
 *             returns a zip plan: the metadata for the zip and a link to each
 *             clip's audio, for the browser to build the zip.
 * - export_history: {} -- coordinators. The most recent exports' folders,
 *             with short-lived links to each one's metadata files (its
 *             `export.json` says who made it and how).
 * - drive_status: {} -- coordinators. Which backend is in use and, for
 *             Google Drive, which account is connected.
 * - drive_connect: { returnTo } -- coordinators. Google's sign-in address,
 *             to connect Google Drive (see backends/google-drive-connection.ts).
 * - GET /drive-callback -- Google sending the coordinator back after signing in.
 * - GET/PUT ?transfer=<token> -- a transfer link, for storage without signed
 *             links of its own (see backends/transfer.ts).
 * - snapshot: {} -- the daily Supabase Cron job only, identified by the
 *             `x-snapshot-secret` header (the SNAPSHOT_SECRET function secret).
 *             Writes `metadata/snapshot-<date>/`. See export.ts.
 *
 * Backends (`STORAGE_BACKEND`): `supabase` (the default, Supabase Storage in
 * this project), `s3` (any S3-compatible storage), `webdav` and `drive`
 * (Google Drive). See backends/select.ts.
 */

import {
  createClient,
  type SupabaseClient,
} from "npm:@supabase/supabase-js@2.112.3";

import {
  clipMetadata,
  clipPaths,
} from "../../../StorageAdaptor/src/clip-metadata.ts";
import { BackendConfigError, type StorageBackend } from "./backends/backend.ts";
import {
  driveConnection,
  finishDriveConnection,
  isDriveCallback,
  startDriveConnection,
} from "./backends/google-drive-connection.ts";
import { backendFromSecrets } from "./backends/select.ts";
import { handleTransfer } from "./backends/transfer.ts";
import {
  EXPORT_FILE_NAMES,
  type ExportRequest,
  type Person,
  type ReviewFilter,
  writeExport,
  writeSnapshot,
  type ZipLayout,
} from "./export.ts";

const MAX_CLIPS_PER_REQUEST = 20;
/**
 * The longest clip accepted: the ceiling on `recording.max_clip_duration_ms`
 * in community-config.yaml (decided 2026-12-08), plus a second for the
 * recorder stopping a little late. The browser reports the length, so this
 * catches mistakes and old app versions, not deliberate tampering.
 */
const MAX_CLIP_MS = 31_000;
const DOWNLOAD_LINK_SECONDS = 300;
const EXPORT_LINK_SECONDS = 600;
/** How many earlier exports the Export page lists. */
const PAST_EXPORTS_SHOWN = 20;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, range",
  "Access-Control-Allow-Methods": "GET, PUT, POST, OPTIONS",
  "Access-Control-Expose-Headers":
    "content-length, content-range, accept-ranges, content-disposition",
};

/** What the browser knows about a clip it's about to upload. */
interface ClipFacts {
  clipId: string;
  promptId: number;
  durationMs: number;
  sampleRate: number;
  recordedAt: string;
}

/** An error the caller should see. */
class BrokerError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { headers: CORS_HEADERS });
  }

  try {
    // Google sending a coordinator back from connecting Google Drive.
    if (isDriveCallback(request)) {
      return await finishDriveConnection(admin, request);
    }

    const storage = backendFromSecrets(admin);

    // A transfer link (WebDAV, Drive playback): the token in the address is
    // the permission, so there's no session to check. See transfer.ts.
    const transfer = new URL(request.url).searchParams.get("transfer");
    if (transfer) {
      return await handleTransfer(request, storage, transfer, CORS_HEADERS);
    }

    const body = await request.json();
    const root = { admin, storage };

    // The daily job has no user session; it proves itself with a shared secret.
    if (body.action === "snapshot") {
      requireSnapshotSecret(request);
      return json(await writeSnapshot(root, new Date()));
    }

    const caller = await callerFor(request);
    switch (body.action) {
      case "upload":
        await requireAnyRole(caller.client, ["speaker"]);
        return json({
          uploads: await prepareUploads(
            storage,
            caller.id,
            body.clips,
            request.headers.get("origin"),
          ),
        });
      case "download":
        await requireAnyRole(caller.client, ["reviewer", "coordinator"]);
        return json({ url: await downloadLink(storage, body.clipId) });
      case "health":
        await requireActive(caller.client);
        return json(await storage.health());
      case "export": {
        await requireAnyRole(caller.client, ["coordinator"]);
        const result = await writeExport(
          root,
          parseExportRequest(body.filters),
          await personFor(caller.id),
          new Date(),
        );
        return json({ ...result, files: await exportLinks(storage, result) });
      }
      case "export_history":
        await requireAnyRole(caller.client, ["coordinator"]);
        return json({ exports: await pastExports(storage) });
      case "drive_status":
        await requireAnyRole(caller.client, ["coordinator"]);
        return json(await driveStatus(storage));
      case "drive_connect":
        await requireAnyRole(caller.client, ["coordinator"]);
        return json({
          url: await startDriveConnection(caller.id, body.returnTo),
        });
      default:
        throw new BrokerError("Unknown action.");
    }
  } catch (error) {
    if (error instanceof BrokerError) {
      return json({ error: error.message }, error.status);
    }
    if (error instanceof BackendConfigError) {
      return json({ error: error.message }, 500);
    }
    console.error(error);
    return json({ error: "Something went wrong." }, 500);
  }
});

/**
 * Writes each clip's metadata file, then returns a signed upload link for its
 * audio. Prompt details come from the database, not the browser.
 */
async function prepareUploads(
  storage: StorageBackend,
  speakerId: string,
  clips: unknown,
  origin: string | null,
) {
  const facts = parseClips(clips);

  // The two lookups don't depend on each other, so run them together.
  const [{ data: saved }, { data: prompts }] = await Promise.all([
    mustSucceed(
      admin
        .from("clip_record")
        .select("id")
        .in(
          "id",
          facts.map((clip) => clip.clipId),
        ),
    ),
    mustSucceed(
      admin
        .from("prompt")
        .select(
          "id, text, secondary_text, language_id, dataset_id, category_id, external_id",
        )
        .in("id", [...new Set(facts.map((clip) => clip.promptId))]),
    ),
  ]);
  if (saved?.length) {
    throw new BrokerError("Some of these clips are already saved.", 409);
  }
  const promptsById = new Map((prompts ?? []).map((p) => [p.id, p]));

  return Promise.all(
    facts.map(async (clip) => {
      const prompt = promptsById.get(clip.promptId);
      if (!prompt) {
        throw new BrokerError(`Prompt ${clip.promptId} doesn't exist.`);
      }
      const paths = clipPaths(clip.promptId, clip.clipId);
      const metadata = clipMetadata(
        { ...clip, speakerId },
        {
          id: prompt.id,
          externalId: prompt.external_id,
          text: prompt.text,
          secondaryText: prompt.secondary_text,
          languageId: prompt.language_id,
          datasetId: prompt.dataset_id,
          categoryId: prompt.category_id,
        },
      );

      // Metadata first: audio must never exist without it. Writing the JSON
      // and signing the link can run together, because the link only reaches
      // the browser once both are done. A retried upload rewrites the same facts.
      const [, target] = await Promise.all([
        storage.writeText(
          paths.metadata,
          JSON.stringify(metadata, null, 2),
          "application/json",
        ),
        storage.uploadTarget(paths.audio, "audio/wav", origin),
      ]);
      return { clipId: clip.clipId, ...target };
    }),
  );
}

/** For the Admin page: the backend in use and the Google Drive connection. */
async function driveStatus(storage: StorageBackend) {
  const backend = Deno.env.get("STORAGE_BACKEND") ?? "supabase";
  if (backend !== "drive") return { backend };
  const connection = await driveConnection(admin);
  if (!connection) return { backend, connection: null };
  // Also check it still works: access can be removed from Google's side.
  const health = await storage.health();
  return {
    backend,
    connection: {
      accountEmail: connection.account_email,
      connectedAt: connection.connected_at,
      problem: health.ok ? null : (health.message ?? "it isn't working"),
    },
  };
}

/** A short-lived link to play one clip's audio. */
async function downloadLink(
  storage: StorageBackend,
  clipId: unknown,
): Promise<string> {
  if (typeof clipId !== "string" || !UUID_PATTERN.test(clipId)) {
    throw new BrokerError("A clip id is required.");
  }
  const { data: clip } = await mustSucceed(
    admin
      .from("clip_record")
      .select("storage_path")
      .eq("id", clipId)
      .maybeSingle(),
  );
  if (!clip) throw new BrokerError("Clip not found.", 404);

  const url = await storage.readLink(clip.storage_path, DOWNLOAD_LINK_SECONDS);
  if (!url) {
    // Clips recorded before the broker (in memory, or another bucket) have a
    // row but no audio here.
    throw new BrokerError("This clip's audio isn't in storage.", 404);
  }
  return url;
}

/** Short-lived download links for an export's files. */
async function exportLinks(
  storage: StorageBackend,
  result: { folder: string; files: string[] },
) {
  return Promise.all(
    result.files.map(async (name) => {
      const url = await storage.readLink(
        `${result.folder}/${name}`,
        EXPORT_LINK_SECONDS,
        name,
      );
      if (!url) throw new Error(`The export file ${name} wasn't written.`);
      return { name, url };
    }),
  );
}

/**
 * The most recent exports, newest first, with links to their metadata files
 * (added 2026-12-08). Folder names are times (`exports/2026-12-08T...`), so
 * sorting by name sorts by time.
 */
async function pastExports(storage: StorageBackend) {
  const folders = (await storage.list("exports"))
    .filter((name) => /^\d{4}-\d{2}-\d{2}T/.test(name))
    .sort()
    .reverse()
    .slice(0, PAST_EXPORTS_SHOWN)
    .map((name) => `exports/${name}`);
  const paths = folders.flatMap((folder) =>
    EXPORT_FILE_NAMES.map((name) => `${folder}/${name}`),
  );
  const links = await storage.readLinks(paths, EXPORT_LINK_SECONDS);
  return folders.map((folder) => ({
    folder,
    files: EXPORT_FILE_NAMES.flatMap((name) => {
      const url = links.get(`${folder}/${name}`);
      return url ? [{ name, url }] : [];
    }),
  }));
}

/** The caller's id and display name, for the export log. */
async function personFor(id: string): Promise<Person> {
  const { data, error } = await admin
    .from("profile")
    .select("id, display_name")
    .eq("id", id)
    .single();
  if (error) throw error;
  return data;
}

function parseExportRequest(filters: unknown): ExportRequest {
  const f = (filters ?? {}) as Record<string, unknown>;
  const allowed: ReviewFilter[] = ["valid", "invalid", "unreviewed"];
  const statuses = Array.isArray(f.statuses)
    ? f.statuses.filter((s): s is ReviewFilter => allowed.includes(s))
    : [];
  if (statuses.length === 0) {
    throw new BrokerError("Choose at least one review status to export.");
  }
  const ids = (value: unknown) =>
    Array.isArray(value) && value.length > 0 ? value.map(String) : null;
  const instant = (value: unknown) => {
    if (value === undefined || value === null || value === "") return null;
    const time = new Date(String(value));
    if (Number.isNaN(time.getTime())) {
      throw new BrokerError("The date range isn't valid.");
    }
    return time.toISOString();
  };
  const layouts: ZipLayout[] = ["nested", "flat"];
  if (
    f.zipLayout !== undefined &&
    !layouts.includes(f.zipLayout as ZipLayout)
  ) {
    throw new BrokerError("Unknown zip layout.");
  }
  return {
    filters: {
      statuses,
      languageIds: ids(f.languageIds),
      datasetIds: ids(f.datasetIds),
      speakerIds: ids(f.speakerIds),
      recordedFrom: instant(f.recordedFrom),
      recordedBefore: instant(f.recordedBefore),
    },
    zipLayout: (f.zipLayout as ZipLayout | undefined) ?? null,
  };
}

function requireSnapshotSecret(request: Request): void {
  const expected = Deno.env.get("SNAPSHOT_SECRET") ?? "";
  const given = request.headers.get("x-snapshot-secret") ?? "";
  if (!expected || !sameText(given, expected)) {
    throw new BrokerError("Not allowed.", 401);
  }
}

/** Compares two strings in time that doesn't depend on where they differ. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) {
    difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return difference === 0;
}

/** Checks the request's shape; the browser is trusted only for audio facts. */
function parseClips(clips: unknown): ClipFacts[] {
  if (
    !Array.isArray(clips) ||
    clips.length === 0 ||
    clips.length > MAX_CLIPS_PER_REQUEST
  ) {
    throw new BrokerError(`Send 1 to ${MAX_CLIPS_PER_REQUEST} clips.`);
  }
  return clips.map((clip) => {
    const valid =
      typeof clip?.clipId === "string" &&
      UUID_PATTERN.test(clip.clipId) &&
      Number.isInteger(clip.promptId) &&
      Number.isInteger(clip.durationMs) &&
      clip.durationMs > 0 &&
      clip.durationMs <= MAX_CLIP_MS &&
      Number.isInteger(clip.sampleRate) &&
      clip.sampleRate > 0 &&
      !Number.isNaN(Date.parse(clip.recordedAt));
    if (!valid) throw new BrokerError("A clip is missing or has bad details.");
    return {
      clipId: clip.clipId,
      promptId: clip.promptId,
      durationMs: clip.durationMs,
      sampleRate: clip.sampleRate,
      recordedAt: new Date(clip.recordedAt).toISOString(),
    };
  });
}

/**
 * The signed-in caller, with a client that acts as them (so RLS applies).
 * `getClaims()` checks the token's signature locally when the project uses
 * asymmetric signing keys, saving a call to the Auth server; with a legacy
 * shared secret it asks the Auth server instead. Disabled accounts are caught
 * by the role checks, which require an active account.
 */
async function callerFor(request: Request) {
  const authorization = request.headers.get("Authorization") ?? "";
  const client: SupabaseClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const token = authorization.replace(/^Bearer\s+/i, "");
  const { data } = await client.auth.getClaims(token);
  const userId = data?.claims?.sub;
  if (!userId) throw new BrokerError("Please sign in.", 401);
  return { id: userId, client };
}

/** `has_role()` also requires an active account, so this checks both. */
async function requireAnyRole(client: SupabaseClient, roles: string[]) {
  const results = await Promise.all(
    roles.map((role) => client.rpc("has_role", { p_role: role })),
  );
  if (!results.some(({ data }) => data === true)) {
    throw new BrokerError("You don't have permission to do that.", 403);
  }
}

async function requireActive(client: SupabaseClient) {
  const { data } = await client.rpc("is_active");
  if (data !== true) throw new BrokerError("This account isn't active.", 403);
}

async function mustSucceed<T extends { error: unknown }>(
  query: PromiseLike<T>,
): Promise<T> {
  const result = await query;
  if (result.error) throw result.error;
  return result;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "content-type": "application/json" },
  });
}
