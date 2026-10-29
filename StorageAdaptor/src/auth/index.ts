// AI-assisted: Generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-19.

export { AuthenticationError } from "./auth-errors";
export type { AuthenticationErrorCode } from "./auth-errors";
export type { AuthenticationProvider } from "./authentication-provider";
export { NoOpAuthenticationProvider } from "./no-op-authentication-provider";
export {
  SupabaseAuthenticationProvider,
  signInEmail,
  USERNAME_EMAIL_DOMAIN,
} from "./supabase-auth-provider";
export type {
  AuthenticatedUser,
  AuthenticationState,
  AuthSession,
  PasswordCredentials,
  UserRole,
} from "./types";
