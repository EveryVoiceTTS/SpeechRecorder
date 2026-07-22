// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: unknown) on 2026-07-21.

import { AuthService, AuthUser, isRole, isSessionExpired } from "./types";
import { type Auth0Client, createAuth0Client } from "@auth0/auth0-spa-js";

const DEFAULT_SCOPE = "openid profile email offline_access";
const DEFAULT_CACHE_KEY = "auth0_auth_user";

const CLAIMS_NS = "https://github.com/EveryVoiceTTS/SpeechRecorder/claims";
const ROLES_CLAIM = `${CLAIMS_NS}/roles`;

/**
 * Auth0-backed implementation of the application authentication service.
 *
 * Responsibilities:
 * - Initialize Auth0 SPA client
 * - Trigger login/logout redirects
 * - Handle redirect callback
 * - Build and cache the authenticated user session
 * - Provide valid access tokens for API calls
 */
export class Auth0AuthService implements AuthService {
  private readonly domain: string;
  private readonly clientId: string;
  private readonly redirectUri: string;
  private readonly audience?: string;
  private readonly scope: string;
  private auth0Client: Auth0Client | null = null;

  private currentUser: AuthUser | null = null;

  /**
   * Creates a new Auth0 authentication service.
   *
   * @param domain - Auth0 tenant domain.
   * @param clientId - Auth0 SPA client identifier.
   * @param redirectUrl - Redirect URI used for login/callback/logout.
   */
  constructor(domain: string, clientId: string, redirectUrl: string) {
    this.domain = domain;
    this.clientId = clientId;
    this.redirectUri = redirectUrl;
    //    this.audience = config.audience;
    this.scope = DEFAULT_SCOPE;
  }

  /**
   * Initializes the Auth0 client and restores cached user state, if present.
   *
   * @returns A promise that resolves when initialization is complete.
   */
  public async init(): Promise<void> {
    await this.ensureClient();

    const raw = localStorage.getItem(DEFAULT_CACHE_KEY);
    if (!raw) return;

    try {
      this.currentUser = JSON.parse(raw) as AuthUser;
    } catch {
      await this.logout();
    }
  }

  /**
   * Starts the Auth0 login flow using redirect.
   *
   * @returns A promise that resolves after redirect has been initiated.
   */
  public async login(): Promise<void> {
    const client = await this.ensureClient();
    await client.loginWithRedirect({
      authorizationParams: {
        redirect_uri: this.redirectUri,
        audience: this.audience,
        scope: this.scope,
      },
    });
  }

  /**
   * Handles the Auth0 redirect callback and loads the current authenticated user.
   *
   * @returns The authenticated user.
   * @throws {Error} If callback succeeds but no authenticated user can be built.
   */
  public async handleCallback(): Promise<AuthUser> {
    const client = await this.ensureClient();
    await client.handleRedirectCallback();
    const user = await this.buildCurrentUser();
    if (!user) {
      throw new Error(
        "Auth0 callback completed but no authenticated user found.",
      );
    }
    return user;
  }

  /**
   * Logs out the current user and clears local cached session state.
   *
   * @returns A promise that resolves when logout processing completes.
   */
  public async logout(): Promise<void> {
    const client = await this.ensureClient();
    await client.logout({
      logoutParams: {
        returnTo: this.redirectUri,
      },
    });

    this.currentUser = null;
    localStorage.removeItem(DEFAULT_CACHE_KEY);
  }

  /**
   * Gets the in-memory current user.
   *
   * @returns The current authenticated user, or null when no user is loaded.
   */
  public async getUser(): Promise<AuthUser | null> {
    return this.currentUser;
  }

  /**
   * Retrieves a currently valid Auth0 access token and refreshes cached user session data.
   *
   * @returns A valid access token string.
   * @throws {Error} If user is not authenticated or the session is expired.
   */
  public async getValidAccessToken(): Promise<string> {
    const client = await this.ensureClient();
    const accessToken = await client.getTokenSilently({
      authorizationParams: {
        audience: this.audience,
        scope: this.scope,
      },
      cacheMode: "on",
    });

    await this.buildCurrentUser(accessToken);

    if (!this.currentUser || isSessionExpired(this.currentUser, 2)) {
      throw new Error("User is not authenticated.");
    }

    return accessToken;
  }

  /**
   * Checks whether the current URL contains Auth0 callback parameters.
   *
   * @returns True when callback query parameters are present; otherwise false.
   */
  public hasCallbackInUrl(): boolean {
    const params = new URLSearchParams(window.location.search);
    return params.has("code") || params.has("error");
  }

  /**
   * Ensures a singleton Auth0 client instance exists.
   *
   * @returns The initialized Auth0 client.
   */
  private async ensureClient(): Promise<Auth0Client> {
    if (this.auth0Client) {
      return this.auth0Client;
    }

    this.auth0Client = await createAuth0Client({
      domain: this.domain,
      clientId: this.clientId,
      authorizationParams: {
        redirect_uri: this.redirectUri,
        audience: this.audience,
        scope: this.scope,
      },
      cacheLocation: "localstorage",
      useRefreshTokens: true,
    });

    return this.auth0Client;
  }

  /**
   * Builds the current user from Auth0 profile and token metadata, then caches it.
   *
   * @param accessTokenOverride - Optional access token to use instead of requesting one.
   * @returns The built authenticated user, or null if unauthenticated.
   * @throws {Error} If authenticated profile does not contain a subject (`sub`).
   */
  private async buildCurrentUser(
    accessTokenOverride?: string,
  ): Promise<AuthUser | null> {
    const client = await this.ensureClient();
    const isAuthenticated = await client.isAuthenticated();
    if (!isAuthenticated) {
      this.currentUser = null;
      localStorage.removeItem(DEFAULT_CACHE_KEY);
      return null;
    }

    const profile = await client.getUser();
    if (!profile?.sub) {
      throw new Error(
        "Authenticated Auth0 profile is missing required subject.",
      );
    }

    const tokenResult = await client.getTokenSilently({
      authorizationParams: {
        audience: this.audience,
        scope: this.scope,
      },
      detailedResponse: true,
      cacheMode: "on",
    });

    const accessToken = accessTokenOverride ?? tokenResult.access_token;
    const expiresAt =
      tokenResult.expires_in && Number.isFinite(tokenResult.expires_in)
        ? Date.now() + tokenResult.expires_in * 1000
        : Date.now() + 3600 * 1000;

    const roles = this.extractRoles(profile);
    this.currentUser = {
      id: profile.sub,
      email: profile.email ?? "",
      name: profile.name,
      accessToken,
      expiresAt,
      roles,
      claims: profile as Record<string, unknown>,
    };

    localStorage.setItem(DEFAULT_CACHE_KEY, JSON.stringify(this.currentUser));
    return this.currentUser;
  }

  private extractRoles(profile: Record<string, unknown>): AuthUser["roles"] {
    const rawRoles = profile[ROLES_CLAIM];
    const roles = Array.isArray(rawRoles)
      ? rawRoles
          .filter((v): v is string => typeof v === "string")
          .filter(isRole)
      : undefined;

    return roles;
  }
}
