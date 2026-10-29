// AI-assisted: Generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-19.

/** Roles recognized by the recording application. */
const USER_ROLES = ["speaker", "reviewer", "coordinator", "operator"] as const;

export type UserRole = (typeof USER_ROLES)[number];

/** The application-facing identity for an authenticated account. */
export interface AuthenticatedUser {
  id: string;
  username: string;
  displayName: string;
  roles: readonly UserRole[];
}

/** An authenticated identity together with its browser access token. */
export interface AuthSession {
  user: AuthenticatedUser;
  accessToken: string;
  expiresAt: Date | null;
}

/** The authentication states an application can observe. */
export type AuthenticationState =
  | { status: "loading" }
  | {
      status: "anonymous";
      /** Why the user was signed out, when it wasn't their choice. */
      reason?: "account-not-active";
    }
  | { status: "authenticated"; session: AuthSession };

/** Credentials used by an authentication provider. */
export interface PasswordCredentials {
  /**
   * Supabase supports email/password natively, so the initial Supabase
   * provider interprets this generic username as an email address. Retaining
   * the generic name preserves a future username-capable provider without an
   * application API change.
   */
  username: string;
  password: string;
}

/**
 * Determines whether an unknown value is a role recognized by the application.
 *
 * @param value - The value to validate.
 * @returns `true` when the value is a valid {@link UserRole}; otherwise, `false`.
 */
export function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && USER_ROLES.includes(value as UserRole);
}
