/**
 * @vitest-environment jsdom
 */

// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.3 Codex) on 2026-07-21.

import { beforeEach, describe, expect, it, vi } from "vitest";
import * as oauth from "oauth4webapi";
import { GoogleAuthService } from "./google-service";

vi.mock("oauth4webapi", async () => {
  const actual =
    await vi.importActual<typeof import("oauth4webapi")>("oauth4webapi");

  return {
    ...actual,
    discoveryRequest: vi.fn(),
    processDiscoveryResponse: vi.fn(),
    generateRandomState: vi.fn(),
    validateAuthResponse: vi.fn(),
    generateRandomCodeVerifier: vi.fn(),
    calculatePKCECodeChallenge: vi.fn(),
    authorizationCodeGrantRequest: vi.fn(),
    processAuthorizationCodeResponse: vi.fn(),
    getValidatedIdTokenClaims: vi.fn(),
    refreshTokenGrantRequest: vi.fn(),
    processRefreshTokenResponse: vi.fn(),
    ClientSecretPost: vi.fn(),
    None: vi.fn(),
  };
});

describe("GoogleAuthService", () => {
  const authorizationEndpoint = "https://accounts.google.com/o/oauth2/v2/auth";
  const tokenEndpoint = "https://oauth2.googleapis.com/token";
  const redirectUri = "http://localhost:3000/callback";

  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();

    Object.defineProperty(window, "location", {
      value: new URL("http://localhost:3000/"),
      writable: true,
      configurable: true,
    });

    vi.spyOn(window.history, "replaceState").mockImplementation(() => {});

    vi.mocked(oauth.discoveryRequest).mockResolvedValue({} as Response);
    vi.mocked(oauth.processDiscoveryResponse).mockResolvedValue({
      issuer: "https://accounts.google.com",
      authorization_endpoint: authorizationEndpoint,
      token_endpoint: tokenEndpoint,
    } as oauth.AuthorizationServer);
  });

  it("init should discover metadata and hydrate user from localStorage", async () => {
    const storedUser = {
      id: "u1",
      email: "u1@example.com",
      name: "User One",
      accessToken: "token-1",
      expiresAt: Date.now() + 3600_000,
    };

    localStorage.setItem("google_auth_user", JSON.stringify(storedUser));

    const service = new GoogleAuthService("client-id", redirectUri);

    await service.init();

    expect(oauth.discoveryRequest).toHaveBeenCalledOnce();
    expect(oauth.processDiscoveryResponse).toHaveBeenCalledOnce();
    await expect(service.getUser()).resolves.toEqual(storedUser);
  });

  it("init should clear invalid stored user JSON via logout", async () => {
    localStorage.setItem("google_auth_user", "{not-valid-json");
    sessionStorage.setItem("google_auth_state", "state");
    sessionStorage.setItem("google_code_verifier", "verifier");

    const service = new GoogleAuthService("client-id", redirectUri);
    await service.init();

    await expect(service.getUser()).resolves.toBeNull();
    expect(localStorage.getItem("google_auth_user")).toBeNull();
    expect(sessionStorage.getItem("google_auth_state")).toBeNull();
    expect(sessionStorage.getItem("google_code_verifier")).toBeNull();
  });

  it("login (implicit) should build auth URL with token/id_token response type", async () => {
    vi.mocked(oauth.generateRandomState).mockReturnValue("state-123");

    const service = new GoogleAuthService("client-id", redirectUri);

    await service.login();

    const finalHref = window.location.href;
    const url = new URL(finalHref);

    expect(url.origin + url.pathname).toBe(authorizationEndpoint);
    expect(url.searchParams.get("client_id")).toBe("client-id");
    expect(url.searchParams.get("redirect_uri")).toBe(redirectUri);
    expect(url.searchParams.get("response_type")).toBe("token id_token");
    expect(url.searchParams.get("state")).toBe("state-123");
    expect(sessionStorage.getItem("google_auth_state")).toBe("state-123");
  });

  it("login (code) should include PKCE challenge and consent params", async () => {
    vi.mocked(oauth.generateRandomState).mockReturnValue("state-code");
    vi.mocked(oauth.generateRandomCodeVerifier).mockReturnValue("verifier-1");
    vi.mocked(oauth.calculatePKCECodeChallenge).mockResolvedValue(
      "challenge-1",
    );

    const service = new GoogleAuthService(
      "client-id",
      redirectUri,
      "secret-xyz",
    );

    await service.login();

    const url = new URL(window.location.href);

    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("code_challenge")).toBe("challenge-1");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("prompt")).toBe("consent");
    expect(sessionStorage.getItem("google_code_verifier")).toBe("verifier-1");
  });

  it("login should throw when authorization endpoint is missing", async () => {
    vi.mocked(oauth.processDiscoveryResponse).mockResolvedValue({
      issuer: "https://accounts.google.com",
      token_endpoint: tokenEndpoint,
    } as oauth.AuthorizationServer);

    const service = new GoogleAuthService("client-id", redirectUri);

    await expect(service.login()).rejects.toThrow(
      /did not provide an authorization endpoint/i,
    );
  });

  it("handleCallback (implicit) should parse tokens, persist user, and clear URL", async () => {
    const now = Date.now();
    vi.useFakeTimers();
    vi.setSystemTime(now);

    Object.defineProperty(window, "location", {
      value: new URL(
        "http://localhost:3000/callback#access_token=atk&id_token=idt&expires_in=1200&state=ok",
      ),
      writable: true,
      configurable: true,
    });

    sessionStorage.setItem("google_auth_state", "ok");

    vi.mocked(oauth.validateAuthResponse).mockReturnValue(
      new URLSearchParams({
        access_token: "atk",
        id_token: "idt",
        expires_in: "1200",
        state: "ok",
      }),
    );

    vi.mocked(oauth.getValidatedIdTokenClaims).mockReturnValue({
      sub: "user-123",
      email: "user@example.com",
      name: "User",
      aud: "client-id",
      exp: Math.floor(Date.now() / 1000) + 3600,
      iat: Math.floor(Date.now() / 1000),
      iss: "https://accounts.google.com",
    });

    const service = new GoogleAuthService("client-id", redirectUri);

    const user = await service.handleCallback();

    expect(user.id).toBe("user-123");
    expect(user.email).toBe("user@example.com");
    expect(user.accessToken).toBe("atk");
    expect(user.expiresAt).toBe(now + 1_200_000);

    const persisted = localStorage.getItem("google_auth_user");
    expect(persisted).toContain("user-123");
    expect(window.history.replaceState).toHaveBeenCalledOnce();

    vi.useRealTimers();
  });

  it("getValidAccessToken should return current token when not expired", async () => {
    const future = Date.now() + 30 * 60 * 1000;
    localStorage.setItem(
      "google_auth_user",
      JSON.stringify({
        id: "u1",
        email: "u1@example.com",
        accessToken: "valid-token",
        expiresAt: future,
      }),
    );

    const service = new GoogleAuthService("client-id", redirectUri);
    await service.init();

    await expect(service.getValidAccessToken()).resolves.toBe("valid-token");
  });

  it("getValidAccessToken should throw for expired implicit sessions", async () => {
    localStorage.setItem(
      "google_auth_user",
      JSON.stringify({
        id: "u1",
        email: "u1@example.com",
        accessToken: "expired-token",
        expiresAt: Date.now() - 1,
      }),
    );

    const service = new GoogleAuthService("client-id", redirectUri);
    await service.init();

    await expect(service.getValidAccessToken()).rejects.toThrow(
      /Implicit session expired/i,
    );
  });

  it("getValidAccessToken should throw when user is not authenticated", async () => {
    const service = new GoogleAuthService("client-id", redirectUri);
    await service.init();

    await expect(service.getValidAccessToken()).rejects.toThrow(
      /User is not authenticated/i,
    );
  });

  it("getValidAccessToken should throw for expired code session without refresh token", async () => {
    localStorage.setItem(
      "google_auth_user",
      JSON.stringify({
        id: "u1",
        email: "u1@example.com",
        accessToken: "expired-token",
        expiresAt: Date.now() - 1,
      }),
    );

    const service = new GoogleAuthService("client-id", redirectUri, "secret");
    await service.init();

    await expect(service.getValidAccessToken()).rejects.toThrow(
      /Refresh token missing/i,
    );
  });

  it("getValidAccessToken should refresh token in code mode", async () => {
    localStorage.setItem(
      "google_auth_user",
      JSON.stringify({
        id: "u1",
        email: "u1@example.com",
        accessToken: "old-token",
        refreshToken: "refresh-1",
        expiresAt: Date.now() - 1,
      }),
    );

    vi.mocked(oauth.ClientSecretPost).mockReturnValue({} as oauth.ClientAuth);
    vi.mocked(oauth.refreshTokenGrantRequest).mockResolvedValue({} as Response);
    vi.mocked(oauth.processRefreshTokenResponse).mockResolvedValue({
      access_token: "new-token",
      expires_in: 1800,
      refresh_token: "refresh-2",
      token_type: "bearer",
    } as oauth.TokenEndpointResponse);

    const service = new GoogleAuthService(
      "client-id",
      redirectUri,
      "secret-xyz",
    );
    await service.init();

    await expect(service.getValidAccessToken()).resolves.toBe("new-token");

    const persisted = JSON.parse(
      localStorage.getItem("google_auth_user") || "{}",
    ) as { accessToken?: string; refreshToken?: string };

    expect(persisted.accessToken).toBe("new-token");
    expect(persisted.refreshToken).toBe("refresh-2");
  });

  it("logout should clear user and storage/session state", async () => {
    localStorage.setItem(
      "google_auth_user",
      JSON.stringify({
        id: "u1",
        email: "u1@example.com",
        accessToken: "token",
        expiresAt: Date.now() + 1000,
      }),
    );
    sessionStorage.setItem("google_code_verifier", "v");
    sessionStorage.setItem("google_auth_state", "s");

    const service = new GoogleAuthService("client-id", redirectUri);
    await service.init();

    await service.logout();

    await expect(service.getUser()).resolves.toBeNull();
    expect(localStorage.getItem("google_auth_user")).toBeNull();
    expect(sessionStorage.getItem("google_code_verifier")).toBeNull();
    expect(sessionStorage.getItem("google_auth_state")).toBeNull();
  });

  it("hasCallbackInUrl should detect callback params based on mode", () => {
    const implicitService = new GoogleAuthService("client-id", redirectUri);

    Object.defineProperty(window, "location", {
      value: new URL("http://localhost:3000/callback#access_token=atk"),
      writable: true,
      configurable: true,
    });

    expect(implicitService.hasCallbackInUrl()).toBe(true);

    const codeService = new GoogleAuthService(
      "client-id",
      redirectUri,
      "secret-xyz",
    );

    Object.defineProperty(window, "location", {
      value: new URL("http://localhost:3000/callback?code=abc"),
      writable: true,
      configurable: true,
    });

    expect(codeService.hasCallbackInUrl()).toBe(true);
  });

  it("handleCallback (code) should exchange code and persist refreshed user", async () => {
    const now = Date.now();
    vi.useFakeTimers();
    vi.setSystemTime(now);

    Object.defineProperty(window, "location", {
      value: new URL("http://localhost:3000/callback?code=abc&state=ok"),
      writable: true,
      configurable: true,
    });

    sessionStorage.setItem("google_auth_state", "ok");
    sessionStorage.setItem("google_code_verifier", "verifier-1");

    const params = new URLSearchParams({ code: "abc", state: "ok" });
    vi.mocked(oauth.validateAuthResponse).mockReturnValue(params);
    vi.mocked(oauth.ClientSecretPost).mockReturnValue({} as oauth.ClientAuth);
    vi.mocked(oauth.authorizationCodeGrantRequest).mockResolvedValue(
      {} as Response,
    );
    vi.mocked(oauth.processAuthorizationCodeResponse).mockResolvedValue({
      access_token: "atk-code",
      refresh_token: "rtk-code",
      id_token: "idt-code",
      expires_in: 900,
      token_type: "bearer",
    } as oauth.TokenEndpointResponse);
    vi.mocked(oauth.getValidatedIdTokenClaims).mockReturnValue({
      sub: "user-code",
      email: "code@example.com",
      name: "Code User",
      aud: "client-id",
      exp: Math.floor(Date.now() / 1000) + 3600,
      iat: Math.floor(Date.now() / 1000),
      iss: "https://accounts.google.com",
    });

    const service = new GoogleAuthService("client-id", redirectUri, "secret");
    const user = await service.handleCallback();

    expect(user.id).toBe("user-code");
    expect(user.accessToken).toBe("atk-code");
    expect(user.refreshToken).toBe("rtk-code");
    expect(user.expiresAt).toBe(now + 900_000);

    expect(oauth.authorizationCodeGrantRequest).toHaveBeenCalledOnce();
    expect(oauth.processAuthorizationCodeResponse).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem("google_auth_state")).toBeNull();
    expect(sessionStorage.getItem("google_code_verifier")).toBeNull();

    vi.useRealTimers();
  });

  it("handleCallback (code) should throw when code_verifier is missing", async () => {
    Object.defineProperty(window, "location", {
      value: new URL("http://localhost:3000/callback?code=abc&state=ok"),
      writable: true,
      configurable: true,
    });

    sessionStorage.setItem("google_auth_state", "ok");
    vi.mocked(oauth.validateAuthResponse).mockReturnValue(
      new URLSearchParams({ code: "abc", state: "ok" }),
    );

    const service = new GoogleAuthService("client-id", redirectUri, "secret");

    await expect(service.handleCallback()).rejects.toThrow(
      /Missing transaction state \(code_verifier\)/i,
    );
  });

  it("handleCallback should throw when id_token is missing", async () => {
    Object.defineProperty(window, "location", {
      value: new URL(
        "http://localhost:3000/callback#access_token=atk&state=ok",
      ),
      writable: true,
      configurable: true,
    });

    sessionStorage.setItem("google_auth_state", "ok");
    vi.mocked(oauth.validateAuthResponse).mockReturnValue(
      new URLSearchParams({ access_token: "atk", state: "ok" }),
    );

    const service = new GoogleAuthService("client-id", redirectUri);

    await expect(service.handleCallback()).rejects.toThrow(
      /failed to return an ID token/i,
    );
  });

  it("hasCallbackInUrl should return false when no callback params are present", () => {
    const implicitService = new GoogleAuthService("client-id", redirectUri);

    Object.defineProperty(window, "location", {
      value: new URL("http://localhost:3000/callback"),
      writable: true,
      configurable: true,
    });

    expect(implicitService.hasCallbackInUrl()).toBe(false);

    const codeService = new GoogleAuthService(
      "client-id",
      redirectUri,
      "secret",
    );
    expect(codeService.hasCallbackInUrl()).toBe(false);
  });

  it("hasCallbackInUrl should detect error param for both modes", () => {
    Object.defineProperty(window, "location", {
      value: new URL("http://localhost:3000/callback?error=access_denied"),
      writable: true,
      configurable: true,
    });

    const implicitService = new GoogleAuthService("client-id", redirectUri);
    const codeService = new GoogleAuthService(
      "client-id",
      redirectUri,
      "secret",
    );

    expect(implicitService.hasCallbackInUrl()).toBe(true);
    expect(codeService.hasCallbackInUrl()).toBe(true);
  });
});
