// AI-assisted: Code generated with help from Claude Code
// (model: Claude Opus 5.5) on 2026-10-29.

/**
 * Creates and manages accounts without sending any email (decided 2026-10-29;
 * see supabase/migrations/20261104120000_accounts.sql).
 *
 * Runs on Supabase with the service-role key, which the browser must never
 * hold. Deploy with `supabase functions deploy accounts` (add `--use-api` if
 * Docker isn't installed).
 *
 * Actions (POST JSON with an `action` field):
 * - redeem:  { code, username, password } -- anyone with an invite code. Creates
 *            a pending (banned) account that a coordinator then approves.
 * - reset:   { code, password } -- anyone with a reset code.
 * - approve | disable | enable: { profileId } -- coordinators only, checked
 *            from the caller's JWT.
 *
 * TODO: optional Google sign-in with an email allowlist, for operators who
 * want verified emails.
 * TODO: QR codes for invite links, for in-person sign-up sessions.
 */

import {
  createClient,
  type SupabaseClient,
} from "npm:@supabase/supabase-js@2.112.3";

/**
 * Usernames sign in through an email-shaped placeholder that never receives
 * mail. Must match USERNAME_EMAIL_DOMAIN in
 * StorageAdaptor/src/auth/supabase-auth-provider.ts.
 */
const USERNAME_EMAIL_DOMAIN = "users.speechrecorder.invalid";

/** How long a ban lasts while an account is pending or disabled (about 100 years). */
const BANNED = "876000h";

/** Usernames: 3-32 lowercase letters, numbers, dots, dashes, and underscores. */
const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;
const MIN_PASSWORD_LENGTH = 8;

/** Failed code attempts allowed per IP address in each window. */
const MAX_FAILED_ATTEMPTS = 10;
const ATTEMPT_WINDOW_MINUTES = 15;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/** An error the caller should see, with a stable code for the app to react to. */
class AccountsError extends Error {
  constructor(
    readonly code: string,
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
    const body = await request.json();
    switch (body.action) {
      case "redeem":
        await redeemInvite(
          clientIp(request),
          body.code,
          body.username,
          body.password,
        );
        break;
      case "reset":
        await resetPassword(clientIp(request), body.code, body.password);
        break;
      case "approve":
      case "disable":
      case "enable":
        await setAccountStatus(request, body.action, body.profileId);
        break;
      default:
        throw new AccountsError("unknown-action", "Unknown action.");
    }
    return json({ ok: true });
  } catch (error) {
    if (error instanceof AccountsError) {
      return json({ error: error.code, message: error.message }, error.status);
    }
    console.error(error);
    return json(
      {
        error: "server-error",
        message: "Something went wrong. Please try again.",
      },
      500,
    );
  }
});

/** Creates a pending account from an invite code. */
async function redeemInvite(
  ip: string,
  code: unknown,
  username: unknown,
  password: unknown,
) {
  await checkRateLimit(ip);
  const cleanUsername = String(username ?? "")
    .trim()
    .toLowerCase();
  if (!USERNAME_PATTERN.test(cleanUsername)) {
    throw new AccountsError(
      "invalid-username",
      "Usernames are 3 to 32 characters: lowercase letters, numbers, dots, dashes, and underscores.",
    );
  }
  checkPassword(password);

  const invite = await findByCode(ip, "invite", code);
  if (invite.revoked_at) {
    throw new AccountsError(
      "revoked",
      "This invite was cancelled. Ask your coordinator for a new one.",
    );
  }
  if (invite.redeemed_at) {
    throw new AccountsError(
      "used",
      "This invite has already been used. Ask your coordinator for a new one.",
    );
  }
  if (new Date(invite.expires_at) < new Date()) {
    throw new AccountsError(
      "expired",
      "This invite has expired. Ask your coordinator for a new one.",
    );
  }

  const { data: existing, error: lookupError } = await admin
    .from("profile")
    .select("id")
    .eq("username", cleanUsername)
    .maybeSingle();
  if (lookupError) {
    throw new Error(lookupError.message);
  }
  if (existing) {
    throw new AccountsError(
      "username-taken",
      "That username is taken. Please choose another.",
    );
  }

  // Claim the invite first, so two people can't use it at the same time.
  const { data: claimed } = await admin
    .from("invite")
    .update({ redeemed_at: new Date().toISOString() })
    .eq("id", invite.id)
    .is("redeemed_at", null)
    .is("revoked_at", null)
    .select("id");
  if (!claimed?.length) {
    throw new AccountsError(
      "used",
      "This invite has already been used. Ask your coordinator for a new one.",
    );
  }

  const { data: created, error } = await admin.auth.admin.createUser({
    email: `${cleanUsername}@${USERNAME_EMAIL_DOMAIN}`,
    password: String(password),
    email_confirm: true,
    ban_duration: BANNED,
    user_metadata: {
      username: cleanUsername,
      display_name: invite.display_name,
    },
  });
  if (error || !created.user) {
    // Give the invite back so the person can try again.
    await admin
      .from("invite")
      .update({ redeemed_at: null })
      .eq("id", invite.id);
    throw new AccountsError(
      "create-failed",
      error?.message ?? "Couldn't create the account.",
    );
  }

  const userId = created.user.id;
  await mustSucceed(
    admin
      .from("profile")
      .update({ roles: invite.roles, status: "pending" })
      .eq("id", userId),
  );
  await mustSucceed(
    admin.from("invite").update({ redeemed_by: userId }).eq("id", invite.id),
  );
  await recordAttempt(ip, true);
}

/** Sets a new password from a reset code. */
async function resetPassword(ip: string, code: unknown, password: unknown) {
  await checkRateLimit(ip);
  checkPassword(password);

  const reset = await findByCode(ip, "password_reset", code);
  if (
    reset.revoked_at ||
    reset.used_at ||
    new Date(reset.expires_at) < new Date()
  ) {
    throw new AccountsError(
      "expired",
      "This reset link has expired or was already used. Ask your coordinator for a new one.",
    );
  }

  const { error } = await admin.auth.admin.updateUserById(reset.profile_id, {
    password: String(password),
  });
  if (error) {
    throw new AccountsError("reset-failed", error.message);
  }
  await mustSucceed(
    admin
      .from("password_reset")
      .update({ used_at: new Date().toISOString() })
      .eq("id", reset.id),
  );
  await recordAttempt(ip, true);
}

/** Approves, disables, or re-enables an account. Coordinators only. */
async function setAccountStatus(
  request: Request,
  action: string,
  profileId: unknown,
) {
  const callerId = await requireCoordinator(request);
  const targetId = String(profileId ?? "");
  if (action === "disable" && targetId === callerId) {
    throw new AccountsError(
      "forbidden",
      "You can't disable your own account.",
      403,
    );
  }

  const { data: profile, error: lookupError } = await admin
    .from("profile")
    .select("status")
    .eq("id", targetId)
    .maybeSingle();
  if (lookupError) {
    throw new Error(lookupError.message);
  }
  if (!profile) {
    throw new AccountsError("not-found", "That person doesn't exist.", 404);
  }
  if (action === "approve" && profile.status !== "pending") {
    throw new AccountsError(
      "not-pending",
      "That account isn't waiting for approval.",
    );
  }

  const status = action === "disable" ? "disabled" : "active";
  // The profile update runs the "keep a coordinator" check, so do it first.
  const { error: profileError } = await admin
    .from("profile")
    .update({ status })
    .eq("id", targetId);
  if (profileError) {
    throw new AccountsError("forbidden", profileError.message, 403);
  }

  const { error } = await admin.auth.admin.updateUserById(targetId, {
    ban_duration: status === "active" ? "none" : BANNED,
  });
  if (error) {
    await admin
      .from("profile")
      .update({ status: profile.status })
      .eq("id", targetId);
    throw new AccountsError("update-failed", error.message);
  }

  // Sign a disabled person out everywhere: end their sessions so they can't be
  // renewed. (The app also signs them out as soon as their status changes.)
  if (status === "disabled") {
    await mustSucceed(admin.rpc("end_sessions", { p_user_id: targetId }));
  }
}

/** The caller's user id, if they're a coordinator. */
async function requireCoordinator(request: Request): Promise<string> {
  const authorization = request.headers.get("Authorization") ?? "";
  const caller: SupabaseClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const token = authorization.replace(/^Bearer\s+/i, "");
  const { data: user } = await caller.auth.getUser(token);
  const { data: allowed } = await caller.rpc("can_manage_people");
  if (!user.user || allowed !== true) {
    throw new AccountsError("forbidden", "Only coordinators can do that.", 403);
  }
  return user.user.id;
}

/** Looks up an invite or reset by its code, counting unknown codes as failures. */
async function findByCode(
  ip: string,
  table: "invite" | "password_reset",
  code: unknown,
) {
  const { data, error } = await admin
    .from(table)
    .select("*")
    .eq("code_hash", await hashCode(String(code ?? "")))
    .maybeSingle();
  if (error) {
    // A database problem, not a bad code: don't count it against the caller.
    throw new Error(error.message);
  }
  if (!data) {
    await recordAttempt(ip, false);
    throw new AccountsError(
      "invalid-code",
      "That code isn't valid. Check the link and try again.",
    );
  }
  return data;
}

/** SHA-256 of the code without dashes or spaces, in upper case (see hash_access_code()). */
async function hashCode(code: string): Promise<string> {
  const normalized = code.replace(/[\s-]/g, "").toUpperCase();
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(normalized),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

async function checkRateLimit(ip: string) {
  const since = new Date(
    Date.now() - ATTEMPT_WINDOW_MINUTES * 60_000,
  ).toISOString();
  const { count, error } = await admin
    .from("code_attempt")
    .select("id", { count: "exact", head: true })
    .eq("ip", ip)
    .eq("succeeded", false)
    .gte("attempted_at", since);
  if (error) {
    throw new Error(error.message);
  }
  if ((count ?? 0) >= MAX_FAILED_ATTEMPTS) {
    throw new AccountsError(
      "too-many-attempts",
      `Too many attempts. Please wait ${ATTEMPT_WINDOW_MINUTES} minutes and try again.`,
      429,
    );
  }
}

async function recordAttempt(ip: string, succeeded: boolean) {
  await mustSucceed(admin.from("code_attempt").insert({ ip, succeeded }));
}

function checkPassword(password: unknown) {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    throw new AccountsError(
      "weak-password",
      `Passwords need at least ${MIN_PASSWORD_LENGTH} characters.`,
    );
  }
}

function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    request.headers.get("cf-connecting-ip") ??
    "unknown"
  );
}

async function mustSucceed(
  query: PromiseLike<{ error: { message: string } | null }>,
) {
  const { error } = await query;
  if (error) {
    throw new Error(error.message);
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}
