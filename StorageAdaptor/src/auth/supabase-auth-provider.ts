// AI-assisted: Generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-19.

import type {
  RealtimeChannel,
  Session,
  SupabaseClient,
} from "@supabase/supabase-js";
import { AuthenticationError } from "./auth-errors";
import type { AuthenticationProvider } from "./authentication-provider";
import type {
  AuthenticationState,
  AuthSession,
  PasswordCredentials,
  UserRole,
} from "./types";
import { isUserRole } from "./types";

/**
 * Usernames sign in through an email-shaped placeholder address that never
 * receives mail, because Supabase password sign-in needs an email. Must match
 * USERNAME_EMAIL_DOMAIN in supabase/functions/accounts/index.ts, which creates
 * these accounts.
 */
export const USERNAME_EMAIL_DOMAIN = "users.speechrecorder.invalid";

/**
 * The email Supabase signs a user in with: an address as typed (anything with
 * an @, e.g. the first coordinator's), or a username's placeholder address.
 */
export function signInEmail(usernameOrEmail: string): string {
  const value = usernameOrEmail.trim();
  return value.includes("@")
    ? value
    : `${value.toLowerCase()}@${USERNAME_EMAIL_DOMAIN}`;
}

type Profile = {
  username: unknown;
  display_name: unknown;
  roles: unknown;
  status: unknown;
};

/** Adapts a supplied Supabase client to the application authentication API. */
export class SupabaseAuthenticationProvider implements AuthenticationProvider {
  private readonly client: SupabaseClient;
  /** Watches the signed-in user's profile, to sign them out if it's disabled. */
  private profileChannel: RealtimeChannel | null = null;
  private watchedUserId: string | null = null;

  /**
   * Creates an authentication provider backed by the supplied Supabase client.
   *
   * @param client - The configured Supabase client to use for authentication.
   */
  public constructor(client: SupabaseClient) {
    this.client = client;
  }

  /**
   * Restores the current Supabase session, if one is available.
   *
   * @returns The authenticated application session, or `null` when anonymous.
   * @throws {AuthenticationError} If the session or its profile cannot be read.
   */
  public async restoreSession(): Promise<AuthSession | null> {
    try {
      const { data, error } = await this.client.auth.getSession();
      if (error) {
        throw toAuthenticationError(error);
      }

      return data.session ? await this.toAuthSession(data.session) : null;
    } catch (error) {
      const authError = toAuthenticationError(error);
      if (authError.code === "account-not-active") {
        await this.signOutLocally();
      }
      throw authError;
    }
  }

  /**
   * Authenticates a user with username and password credentials.
   *
   * @param credentials - The credentials submitted by the user.
   * @returns The authenticated application session.
   * @throws {AuthenticationError} If authentication fails or no session is returned.
   */
  public async signInWithPassword(
    credentials: PasswordCredentials,
  ): Promise<AuthSession> {
    try {
      const { data, error } = await this.client.auth.signInWithPassword({
        email: signInEmail(credentials.username),
        password: credentials.password,
      });
      if (error) {
        throw toAuthenticationError(error, "invalid-credentials");
      }
      if (!data.session) {
        throw new AuthenticationError(
          "unknown",
          "Supabase did not return an authenticated session.",
        );
      }

      return await this.toAuthSession(data.session);
    } catch (error) {
      throw toAuthenticationError(error, "invalid-credentials");
    }
  }

  /**
   * Signs the current user out of Supabase.
   *
   * @throws {AuthenticationError} If sign-out fails.
   */
  public async signOut(): Promise<void> {
    try {
      const { error } = await this.client.auth.signOut();
      if (error) {
        throw toAuthenticationError(error);
      }
    } catch (error) {
      throw toAuthenticationError(error);
    }
  }

  /**
   * Subscribes to Supabase authentication state changes.
   *
   * @param listener - Receives the mapped application authentication state.
   * @returns A function that removes the subscription.
   */
  public subscribe(listener: (state: AuthenticationState) => void): () => void {
    const { data } = this.client.auth.onAuthStateChange((_event, session) => {
      this.watchProfile(session, listener);
      void this.notifyListener(listener, session);
    });

    return () => {
      data.subscription.unsubscribe();
      this.stopWatchingProfile();
    };
  }

  /**
   * Signs the user out as soon as a coordinator disables their account, by
   * listening for changes to their own profile over Supabase Realtime.
   */
  private watchProfile(
    session: Session | null,
    listener: (state: AuthenticationState) => void,
  ): void {
    const userId = session?.user.id ?? null;
    if (userId === this.watchedUserId) {
      return;
    }
    this.stopWatchingProfile();
    if (!userId) {
      return;
    }

    this.watchedUserId = userId;
    this.profileChannel = this.client
      .channel(`profile-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profile",
          filter: `id=eq.${userId}`,
        },
        (payload) => {
          if ((payload.new as { status?: unknown }).status !== "active") {
            void this.signOutInactiveUser(listener);
          }
        },
      )
      .subscribe();
  }

  private stopWatchingProfile(): void {
    if (this.profileChannel) {
      void this.client.removeChannel(this.profileChannel);
    }
    this.profileChannel = null;
    this.watchedUserId = null;
  }

  /** Signs out a user whose account was disabled, and says why. */
  private async signOutInactiveUser(
    listener: (state: AuthenticationState) => void,
  ): Promise<void> {
    this.stopWatchingProfile();
    await this.signOutLocally();
    listener({ status: "anonymous", reason: "account-not-active" });
  }

  /**
   * Forgets the session in this browser. "local" because a disabled account's
   * sessions may already be gone on the server.
   */
  private async signOutLocally(): Promise<void> {
    try {
      await this.client.auth.signOut({ scope: "local" });
    } catch {
      // Nothing more to do: the session is being discarded either way.
    }
  }

  /** Notifies a listener after mapping a Supabase session to application state. */
  private async notifyListener(
    listener: (state: AuthenticationState) => void,
    session: Session | null,
  ): Promise<void> {
    if (!session) {
      listener({ status: "anonymous" });
      return;
    }

    try {
      listener({
        status: "authenticated",
        session: await this.toAuthSession(session),
      });
    } catch (error) {
      // The public subscription state has no error variant; do not expose SDK
      // errors, beyond saying when the account is no longer active.
      if (toAuthenticationError(error).code === "account-not-active") {
        await this.signOutInactiveUser(listener);
        return;
      }
      listener({ status: "anonymous" });
    }
  }

  /**
   * Loads the user's profile and maps a Supabase session to an application session.
   *
   * @param session - The authenticated Supabase session.
   * @returns The corresponding application session.
   * @throws {AuthenticationError} If the profile is missing or invalid.
   */
  private async toAuthSession(session: Session): Promise<AuthSession> {
    const { data, error } = await this.client
      .from("profile")
      .select("username, display_name, roles, status")
      .eq("id", session.user.id)
      .maybeSingle();

    if (error) {
      throw toAuthenticationError(error);
    }
    if (!data) {
      throw new AuthenticationError(
        "profile-not-found",
        "No profile exists for the authenticated user.",
      );
    }

    const profile = data as Profile;
    if (profile.status !== "active") {
      throw new AuthenticationError(
        "account-not-active",
        "This account is waiting for approval, or has been disabled.",
      );
    }
    return {
      user: {
        id: session.user.id,
        username: readProfileText(profile.username, "username"),
        displayName: readProfileText(profile.display_name, "display name"),
        roles: readRoles(profile.roles),
      },
      accessToken: session.access_token,
      expiresAt:
        session.expires_at === undefined || session.expires_at === null
          ? null
          : new Date(session.expires_at * 1000),
    };
  }
}

/** Validates and reads a required text value from an authenticated user's profile. */
function readProfileText(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new AuthenticationError(
      "unknown",
      `The authenticated user's profile has an invalid ${field}.`,
    );
  }
  return value;
}

/** Validates and reads the roles stored on an authenticated user's profile. */
function readRoles(value: unknown): readonly UserRole[] {
  if (!Array.isArray(value) || !value.every(isUserRole)) {
    throw new AuthenticationError(
      "unknown",
      "The authenticated user's profile contains an unsupported role.",
    );
  }
  return value;
}

/** Converts Supabase and runtime errors to the application's authentication error type. */
function toAuthenticationError(
  error: unknown,
  fallback: "invalid-credentials" | "unknown" = "unknown",
): AuthenticationError {
  if (error instanceof AuthenticationError) {
    return error;
  }

  const message =
    error instanceof Error ? error.message : "Authentication failed.";
  const normalizedMessage = message.toLowerCase();
  // Pending and disabled accounts are banned in Supabase (see
  // supabase/functions/accounts/index.ts).
  const banned =
    (error as { code?: unknown } | null)?.code === "user_banned" ||
    normalizedMessage.includes("banned");
  const code = banned
    ? "account-not-active"
    : normalizedMessage.includes("network") ||
        normalizedMessage.includes("fetch")
      ? "network"
      : normalizedMessage.includes("expired")
        ? "session-expired"
        : normalizedMessage.includes("configuration") ||
            normalizedMessage.includes("api key")
          ? "configuration"
          : fallback;

  return new AuthenticationError(code, message, error);
}
