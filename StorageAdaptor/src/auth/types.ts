/**
 * Enumerates application authorization roles assigned to authenticated users.
 * - `Speaker`:  Records sentences read aloud.
 * - `Reviewer`: Listens to clips and marks them valid/invalid.
 * - `Coordinator`: Manages sentence lists, reviews coverage, exports datasets, manages users.
 * - `Operator`: Deploys the app, configures configuration.
 */
export type Role = (typeof ROLE)[number];

const ROLE = ["Speaker", "Reviewer", "Coordinator", "Operator"] as const;

/**
 * Checks whether a string is a valid application role.
 *
 * Acts as a TypeScript type guard, narrowing `value` to `Role` when true.
 *
 * @param value - Role candidate received from external input (for example, auth claims).
 * @returns `true` if `value` matches one of the supported roles in `ROLE`; otherwise, `false`.
 */
export function isRole(value: string): value is Role {
  return ROLE.includes(value as Role);
}

/**
 * Represents an authenticated user session.
 */
export interface AuthUser {
  /** Unique subject identifier from the identity provider. */
  id: string;
  /** Primary email address of the authenticated user. */
  email: string;
  /** Optional display name. */
  name?: string;
  /** Bearer token used to access protected APIs. */
  accessToken: string;
  /** Optional token used to refresh an expired access token. */
  refreshToken?: string;
  /** Access token expiration timestamp in milliseconds since Unix epoch. */
  expiresAt: number; // Timestamp in milliseconds
  /** Optional decoded token claims or provider-specific metadata. */
  claims?: Record<string, unknown>;
  /** Authorization roles granted to the authenticated user. */
  roles?: Role[];
}

/**
 * Contract for authentication providers.
 */
export interface AuthService {
  /** Initialize internal SDK states, check for existing sessions or active
   * redirect hashes */
  init(): Promise<void>;

  /** Kick off the vendor login redirect flow */
  login(): Promise<void>;

  /** Processes the auth code from the URL post-redirect and returns the
   * authenticated user data */
  handleCallback(): Promise<AuthUser>;

  /** Clear client storage and sign out from the identity provider */
  logout(): Promise<void>;

  /** Retrieve the current authenticated user profile silently, or null if
   * unauthenticated */
  getUser(): Promise<AuthUser | null>;

  /** Retrieve a valid access token. */
  getValidAccessToken(): Promise<string>;

  /** Evaluates whether the current browser URL contains OAuth 2.0 response
   * parameters. */
  hasCallbackInUrl(): boolean;
}

/**
 * Evaluates whether a given user session has expired or is nearing expiration.
 * @param user - The active `AuthUser` session profile, or `null` if
 * unauthenticated.
 * @param within - A proactive safety window in minutes. Defaults to `0`
 * (immediate expiration check).
 * @returns `true` if the session is null, completely expired, or falls within
 * the specified buffer window; otherwise `false`.
 */
export function isSessionExpired(user: AuthUser | null, within = 0): boolean {
  if (!user) {
    return true;
  }

  return Date.now() + within * 60 * 1000 > user.expiresAt;
}
