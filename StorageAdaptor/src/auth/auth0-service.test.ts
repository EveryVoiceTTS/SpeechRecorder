/**
 * @vitest-environment jsdom
 */

// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.3 Codex) on 2026-07-22.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAuth0Client, type Auth0Client } from "@auth0/auth0-spa-js";
import { Auth0AuthService } from "./auth0-service";

const CLAIMS_NS = "https://github.com/EveryVoiceTTS/SpeechRecorder/claims";
const ROLES_CLAIM = `${CLAIMS_NS}/roles`;

vi.mock("@auth0/auth0-spa-js", () => ({
  createAuth0Client: vi.fn(),
}));

describe("Auth0AuthService", () => {
  const redirectUri = "http://localhost:3000/callback";

  let client: {
    loginWithRedirect: ReturnType<typeof vi.fn>;
    handleRedirectCallback: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
    getTokenSilently: ReturnType<typeof vi.fn>;
    isAuthenticated: ReturnType<typeof vi.fn>;
    getUser: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();

    Object.defineProperty(window, "location", {
      value: new URL("http://localhost:3000/"),
      writable: true,
      configurable: true,
    });

    client = {
      loginWithRedirect: vi.fn().mockResolvedValue(undefined),
      handleRedirectCallback: vi.fn().mockResolvedValue(undefined),
      logout: vi.fn().mockResolvedValue(undefined),
      getTokenSilently: vi.fn(),
      isAuthenticated: vi.fn(),
      getUser: vi.fn(),
    };

    vi.mocked(createAuth0Client).mockResolvedValue(
      client as unknown as Auth0Client,
    );
  });

  it("init should create client and hydrate user from localStorage", async () => {
    const storedUser = {
      id: "u1",
      email: "u1@example.com",
      accessToken: "token-1",
      expiresAt: Date.now() + 3600_000,
    };

    localStorage.setItem("auth0_auth_user", JSON.stringify(storedUser));

    const service = new Auth0AuthService(
      "tenant.auth0.com",
      "client-id",
      redirectUri,
    );

    await service.init();

    expect(createAuth0Client).toHaveBeenCalledOnce();
    await expect(service.getUser()).resolves.toEqual(storedUser);
  });

  it("init should clear invalid stored user JSON", async () => {
    localStorage.setItem("auth0_auth_user", "{invalid-json");

    const service = new Auth0AuthService(
      "tenant.auth0.com",
      "client-id",
      redirectUri,
    );

    await service.init();

    await expect(service.getUser()).resolves.toBeNull();
    expect(localStorage.getItem("auth0_auth_user")).toBeNull();
    expect(client.logout).toHaveBeenCalledOnce();
  });

  it("login should call Auth0 loginWithRedirect with redirect and scope", async () => {
    const service = new Auth0AuthService(
      "tenant.auth0.com",
      "client-id",
      redirectUri,
    );

    await service.login();

    expect(client.loginWithRedirect).toHaveBeenCalledOnce();
    expect(client.loginWithRedirect).toHaveBeenCalledWith({
      authorizationParams: {
        redirect_uri: redirectUri,
        audience: undefined,
        scope: "openid profile email offline_access",
      },
    });
  });

  it("handleCallback should throw when callback resolves but no user exists", async () => {
    client.isAuthenticated.mockResolvedValue(false);

    const service = new Auth0AuthService(
      "tenant.auth0.com",
      "client-id",
      redirectUri,
    );

    await expect(service.handleCallback()).rejects.toThrow(
      /no authenticated user found/i,
    );
  });

  it("handleCallback should return and persist constructed user", async () => {
    const now = Date.now();
    client.isAuthenticated.mockResolvedValue(true);
    client.getUser.mockResolvedValue({
      sub: "auth0|abc",
      email: "abc@example.com",
      name: "Auth User",
      org: "demo",
      [ROLES_CLAIM]: ["Speaker", "Reviewer", "NotARole"],
    });
    client.getTokenSilently.mockResolvedValue({
      access_token: "callback-token",
      expires_in: 1800,
    });

    const service = new Auth0AuthService(
      "tenant.auth0.com",
      "client-id",
      redirectUri,
    );

    const user = await service.handleCallback();

    expect(client.handleRedirectCallback).toHaveBeenCalledOnce();
    expect(user).toMatchObject({
      id: "auth0|abc",
      email: "abc@example.com",
      name: "Auth User",
      accessToken: "callback-token",
      roles: ["Speaker", "Reviewer"],
    });
    expect(user.expiresAt).toBeGreaterThan(now);

    const persisted = JSON.parse(
      localStorage.getItem("auth0_auth_user") ?? "{}",
    );
    expect(persisted.id).toBe("auth0|abc");
    expect(persisted.accessToken).toBe("callback-token");
    expect(persisted.roles).toEqual(["Speaker", "Reviewer"]);
  });

  it("getValidAccessToken should return token and persist built user", async () => {
    const now = Date.now();
    client.getTokenSilently
      .mockResolvedValueOnce("access-token-1")
      .mockResolvedValueOnce({
        access_token: "ignored-token",
        expires_in: 3600,
      });
    client.isAuthenticated.mockResolvedValue(true);
    client.getUser.mockResolvedValue({
      sub: "auth0|123",
      email: "user@example.com",
      name: "Test User",
      role: "reader",
    });

    const service = new Auth0AuthService(
      "tenant.auth0.com",
      "client-id",
      redirectUri,
    );

    const token = await service.getValidAccessToken();

    expect(token).toBe("access-token-1");
    const user = await service.getUser();
    expect(user).toMatchObject({
      id: "auth0|123",
      email: "user@example.com",
      name: "Test User",
      accessToken: "access-token-1",
    });
    expect(user?.expiresAt).toBeGreaterThan(now);
    expect(localStorage.getItem("auth0_auth_user")).toContain("auth0|123");
  });

  it("getValidAccessToken should throw when session is effectively expired", async () => {
    client.getTokenSilently
      .mockResolvedValueOnce("access-token-1")
      .mockResolvedValueOnce({
        access_token: "ignored-token",
        expires_in: 1,
      });
    client.isAuthenticated.mockResolvedValue(true);
    client.getUser.mockResolvedValue({
      sub: "auth0|123",
      email: "user@example.com",
    });

    const service = new Auth0AuthService(
      "tenant.auth0.com",
      "client-id",
      redirectUri,
    );

    await expect(service.getValidAccessToken()).rejects.toThrow(
      /User is not authenticated/i,
    );
  });

  it("logout should clear in-memory and persisted user", async () => {
    const storedUser = {
      id: "u1",
      email: "u1@example.com",
      accessToken: "token-1",
      expiresAt: Date.now() + 3600_000,
    };

    localStorage.setItem("auth0_auth_user", JSON.stringify(storedUser));

    const service = new Auth0AuthService(
      "tenant.auth0.com",
      "client-id",
      redirectUri,
    );
    await service.init();

    await service.logout();

    expect(client.logout).toHaveBeenCalledWith({
      logoutParams: {
        returnTo: redirectUri,
      },
    });
    await expect(service.getUser()).resolves.toBeNull();
    expect(localStorage.getItem("auth0_auth_user")).toBeNull();
  });

  it("hasCallbackInUrl should detect code or error params", () => {
    Object.defineProperty(window, "location", {
      value: new URL("http://localhost:3000/callback?code=abc123"),
      writable: true,
      configurable: true,
    });

    const service = new Auth0AuthService(
      "tenant.auth0.com",
      "client-id",
      redirectUri,
    );
    expect(service.hasCallbackInUrl()).toBe(true);

    Object.defineProperty(window, "location", {
      value: new URL("http://localhost:3000/callback?error=access_denied"),
      writable: true,
      configurable: true,
    });

    expect(service.hasCallbackInUrl()).toBe(true);

    Object.defineProperty(window, "location", {
      value: new URL("http://localhost:3000/"),
      writable: true,
      configurable: true,
    });

    expect(service.hasCallbackInUrl()).toBe(false);
  });
});
