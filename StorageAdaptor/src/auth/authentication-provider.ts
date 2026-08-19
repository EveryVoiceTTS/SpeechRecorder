// AI-assisted: Generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-19.

import type {
  AuthenticationState,
  AuthSession,
  PasswordCredentials,
} from "./types";

/** Provider-neutral authentication behavior used by the application. */
export interface AuthenticationProvider {
  /** Restores the currently persisted authentication session, if one exists. */
  restoreSession(): Promise<AuthSession | null>;

  /** Authenticates a user with password credentials and returns the new session. */
  signInWithPassword(credentials: PasswordCredentials): Promise<AuthSession>;

  /** Ends the current authenticated session. */
  signOut(): Promise<void>;

  /**
   * Registers a listener that is notified whenever the authentication state changes.
   *
   * @returns A function that removes the listener.
   */
  subscribe(listener: (state: AuthenticationState) => void): () => void;
}
