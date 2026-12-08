// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-12-02.

import type { SupabaseClient } from "npm:@supabase/supabase-js@2.112.3";

import { GoogleDriveFolder } from "../../../../StorageAdaptor/src/google-drive-folder.ts";
import { BackendConfigError, requiredSecret } from "./backend.ts";
import { readToken, signToken } from "./signed.ts";

/**
 * The broker's connection to a coordinator's Google Drive (decided 2026-12-02:
 * the coordinator connects once, and the server keeps the token).
 *
 * 1. On the Admin page, a coordinator asks the broker to connect
 *    (`startDriveConnection`) and is sent to Google's sign-in page.
 * 2. Google sends them back to this function's `/drive-callback` address
 *    (`finishDriveConnection`), with a one-time code. The broker swaps it for
 *    a refresh token, creates the community's folder in their Drive, saves
 *    both (the token in Supabase Vault, see the storage_connection migration)
 *    and sends the coordinator back to the Admin page.
 * 3. From then on, each request gets a fresh access token from the refresh
 *    token (`driveAccessToken`).
 *
 * The `drive.file` scope only lets the app see files it created itself, so
 * the connection can't read anything else in the coordinator's Drive.
 *
 * Function secrets: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, from the Google
 * Cloud project's OAuth client (see "Google Drive" in docs/docs/supabase-setup.md).
 */

const SCOPES = "https://www.googleapis.com/auth/drive.file openid email";
const PURPOSE = "drive-connect";
const SIGN_IN_SECONDS = 600;

/** The saved connection, as `drive_connection()` returns it. */
export interface DriveConnection {
  root_folder_id: string;
  account_email: string;
  connected_by: string;
  connected_at: string;
  refresh_token: string;
}

/** What the sign-in `state` carries from step 1 to step 2. */
interface SignIn {
  userId: string;
  returnTo: string;
}

/** Where Google sends the coordinator back to: register it on the OAuth client. */
export function driveRedirectUri(): string {
  return `${Deno.env.get("SUPABASE_URL")}/functions/v1/storage/drive-callback`;
}

/** Whether this request is Google sending a coordinator back. */
export function isDriveCallback(request: Request): boolean {
  return (
    request.method === "GET" &&
    new URL(request.url).pathname.endsWith("/drive-callback")
  );
}

/** Step 1: Google's sign-in address for this coordinator. */
export async function startDriveConnection(
  userId: string,
  returnTo: unknown,
): Promise<string> {
  if (typeof returnTo !== "string" || !/^https?:\/\//.test(returnTo)) {
    throw new BackendConfigError("The page to come back to is missing.");
  }
  const state = await signToken(
    PURPOSE,
    { userId, returnTo } satisfies SignIn,
    SIGN_IN_SECONDS,
  );
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: requiredSecret("GOOGLE_CLIENT_ID"),
    redirect_uri: driveRedirectUri(),
    response_type: "code",
    scope: SCOPES,
    // A refresh token, and asked for every time, so Google always sends one.
    access_type: "offline",
    prompt: "consent",
    state,
  }).toString();
  return url.toString();
}

/**
 * Step 2: Google has sent the coordinator back. Saves the connection and
 * sends them on to the Admin page, with `?drive=connected` (or `cancelled`,
 * `not_allowed` or `failed`) for it to show.
 */
export async function finishDriveConnection(
  admin: SupabaseClient,
  request: Request,
): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const signIn = await readToken<SignIn>(PURPOSE, params.get("state") ?? "");
  if (!signIn) {
    return new Response(
      "This sign-in has expired. Go back to the Admin page and connect Google Drive again.",
      { status: 400, headers: { "content-type": "text/plain; charset=utf-8" } },
    );
  }
  const backTo = (result: string) => {
    const url = new URL(signIn.returnTo);
    url.searchParams.set("drive", result);
    return Response.redirect(url.toString(), 303);
  };

  const code = params.get("code");
  if (!code) return backTo("cancelled"); // e.g. they pressed Cancel at Google

  try {
    // Google's redirect doesn't carry the app sign-in, so check the person
    // who started this (named in the signed state) is still an active
    // coordinator: their role could have been removed in the meantime.
    if (!(await isActiveCoordinator(admin, signIn.userId))) {
      return backTo("not_allowed");
    }

    const tokens = await googleTokens({
      grant_type: "authorization_code",
      code,
      redirect_uri: driveRedirectUri(),
    });
    if (!tokens.refresh_token) {
      throw new Error("Google didn't send a refresh token.");
    }
    const email = await accountEmail(tokens.access_token);

    // Connecting the same account again keeps its folder; another account
    // gets a new one (the app can't see folders another account made).
    const previous = await driveConnection(admin);
    let rootFolderId = previous?.root_folder_id;
    if (!rootFolderId || previous?.account_email !== email) {
      const folder = new GoogleDriveFolder();
      folder.connect(tokens.access_token, "");
      rootFolderId = await folder.createRootFolder(
        requiredSecret("STORAGE_PREFIX"),
      );
    }

    const { error } = await admin.rpc("save_drive_connection", {
      p_refresh_token: tokens.refresh_token,
      p_root_folder_id: rootFolderId,
      p_account_email: email,
      p_connected_by: signIn.userId,
    });
    if (error) throw error;
    cached = {
      refreshToken: tokens.refresh_token,
      accessToken: tokens.access_token,
      expiresAt: expiry(tokens.expires_in),
    };
    return backTo("connected");
  } catch (error) {
    console.error(error);
    return backTo("failed");
  }
}

/** Whether this account is active and has the coordinator role. */
async function isActiveCoordinator(
  admin: SupabaseClient,
  userId: string,
): Promise<boolean> {
  const { data, error } = await admin
    .from("profile")
    .select("status, roles")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data?.status === "active" && data.roles.includes("coordinator");
}

/** The saved connection, or null if nobody has connected Google Drive. */
export async function driveConnection(
  admin: SupabaseClient,
): Promise<DriveConnection | null> {
  const { data, error } = await admin.rpc("drive_connection");
  if (error) throw error;
  return (data as DriveConnection[])[0] ?? null;
}

/** Kept between requests while this function instance stays warm. */
let cached: {
  refreshToken: string;
  accessToken: string;
  expiresAt: number;
} | null = null;

/** Step 3: a current access token for the connection. */
export async function driveAccessToken(
  connection: DriveConnection,
): Promise<string> {
  if (
    cached?.refreshToken === connection.refresh_token &&
    cached.expiresAt > Date.now()
  ) {
    return cached.accessToken;
  }
  const tokens = await googleTokens({
    grant_type: "refresh_token",
    refresh_token: connection.refresh_token,
  });
  cached = {
    refreshToken: connection.refresh_token,
    accessToken: tokens.access_token,
    expiresAt: expiry(tokens.expires_in),
  };
  return tokens.access_token;
}

/** A token's expiry, a minute early so it isn't used as it runs out. */
function expiry(expiresInSeconds: number): number {
  return Date.now() + (expiresInSeconds - 60) * 1000;
}

interface GoogleTokens {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
}

/** Asks Google's token endpoint for tokens. */
async function googleTokens(
  grant: Record<string, string>,
): Promise<GoogleTokens> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: requiredSecret("GOOGLE_CLIENT_ID"),
      client_secret: requiredSecret("GOOGLE_CLIENT_SECRET"),
      ...grant,
    }),
  });
  const body = await response.json();
  if (body.error === "invalid_grant") {
    // Revoked, or unused for six months, or (for an OAuth app still in
    // "Testing") older than seven days.
    throw new BackendConfigError(
      "The Google Drive connection has expired or was removed. A coordinator needs to connect Google Drive again on the Admin page.",
    );
  }
  if (!response.ok) {
    throw new Error(
      `Google token request failed (${response.status}): ${body.error}`,
    );
  }
  return body;
}

/** The email address of the Google account a token belongs to. */
async function accountEmail(accessToken: string): Promise<string> {
  const response = await fetch(
    "https://openidconnect.googleapis.com/v1/userinfo",
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!response.ok) {
    throw new Error(`Google account lookup failed (${response.status})`);
  }
  return (await response.json()).email;
}
