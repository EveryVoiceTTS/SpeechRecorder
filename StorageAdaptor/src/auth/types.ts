export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  /** Stores vendor-specific raw tokens (e.g., Google access token for Drive API) */
  accessToken: string;
  /** Arbitrary dictionary to capture extra identity/permission claims from Auth0 */
  claims?: Record<string, any>;
  refreshToken?: string;
  expiresAt: number; // Timestamp in milliseconds
}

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
