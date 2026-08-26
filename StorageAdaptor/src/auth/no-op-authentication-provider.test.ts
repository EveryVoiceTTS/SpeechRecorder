// AI-assisted: Generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-26.

import { describe, expect, it } from "vitest";
import { NoOpAuthenticationProvider } from "./no-op-authentication-provider";

describe("NoOpAuthenticationProvider", () => {
  it("restores the default test-user session", async () => {
    await expect(
      new NoOpAuthenticationProvider().restoreSession(),
    ).resolves.toMatchObject({
      user: {
        id: "testuser",
        roles: ["coordinator", "operator", "reviewer", "speaker"],
      },
    });
  });

  it("returns the default test-user session for any password credentials", async () => {
    await expect(
      new NoOpAuthenticationProvider().signInWithPassword({
        username: "speaker@example.org",
        password: "safe-password",
      }),
    ).resolves.toMatchObject({
      user: {
        id: "testuser",
        roles: ["coordinator", "operator", "reviewer", "speaker"],
      },
    });
  });

  it("provides safe no-op sign-out and subscription cleanup", async () => {
    const provider = new NoOpAuthenticationProvider();

    await expect(provider.signOut()).resolves.toBeUndefined();
    const cleanup = provider.subscribe();
    cleanup();
  });
});
