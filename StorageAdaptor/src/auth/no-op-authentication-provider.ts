// AI-assisted: Generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-26.

import type { AuthenticationProvider } from "./authentication-provider";
import type { AuthSession, PasswordCredentials } from "./types";

const defaultUser: AuthSession = {
  user: {
    displayName: "Test User",
    username: "testuser@example.com",
    id: "testuser",
    roles: ["coordinator", "operator", "reviewer", "speaker"],
  },
  accessToken: "",
  expiresAt: null,
};

/**
 * An authentication provider for deployments where authentication is disabled.
 */
export class NoOpAuthenticationProvider implements AuthenticationProvider {
  public async restoreSession(): Promise<AuthSession | null> {
    return defaultUser;
  }

  public async signInWithPassword(
    credentials: PasswordCredentials,
  ): Promise<AuthSession> {
    void credentials; // Unused parameter, but required by interface
    return defaultUser;
  }

  public async signOut(): Promise<void> {}

  public subscribe(): () => void {
    return () => {};
  }
}
