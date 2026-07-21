import * as oauth from "oauth4webapi";
import { AuthService, AuthUser, isSessionExpired } from "./types";

type AuthMode = "implicit" | "code";

type CallbackResult = {
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
  claims: Record<string, unknown>;
};

function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split(".");
  if (parts.length < 2) {
    throw new Error("Invalid ID token format.");
  }

  const base64Url = parts[1];
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const json = atob(padded);
  return JSON.parse(json) as Record<string, unknown>;
}

/**
 * A client-side service managing Google OAuth 2.0 and OpenID Connect (OIDC) authentication.
 *
 * This service encapsulates the lifecycle of user authentication across both client-side implicit
 * flows and secure authorization code flows with PKCE. It provides mechanisms for routing browser
 * redirects, parsing identity claims, persisting sessions in local storage, and proactively
 * refreshing credentials before expiration.
 */
export class GoogleAuthService implements AuthService {
  private issuer = new URL("https://accounts.google.com");
  private clientId: string;
  private clientSecret?: string;
  private redirectUri: string;
  private mode: AuthMode;
  private scope =
    "openid email profile https://www.googleapis.com/auth/drive.file";

  private client: oauth.Client;
  private authorizationServer!: oauth.AuthorizationServer;
  private currentUser: AuthUser | null = null;

  private initPromise: Promise<void> | null = null;
  private isInitialized = false;

  /**
   * Initializes a new instance of the Google Authentication Service.
   *
   * @param clientId - The unique application identifier registered in your Google Cloud Console.
   * @param redirectUri - The target URL where Google will redirect the browser after authentication
   * completes.
   * @param clientSecret - The client secret key required exclusively for backend token exchanges in
   * the Authorization Code flow.
   */
  constructor(clientId: string, redirectUri: string, clientSecret?: string) {
    this.clientId = clientId;
    this.redirectUri = redirectUri;
    this.mode = clientSecret ? "code" : "implicit";
    this.clientSecret = clientSecret;

    this.client = {
      client_id: this.clientId,
      ...(this.mode === "implicit" && { token_endpoint_auth_method: "none" }),
    };
  }

  /**
   * Initializes the Google Authentication Service configuration and session
   * state. This method performs runtime discovery of Google's OAuth 2.0
   * authorization server metadata and attempts to restore an existing user
   * session from local storage.
   *
   * This method incorporates a short-circuit optimization for active sessions
   * and handles concurrency deduplication. If called multiple times
   * concurrently subsequent invocations will await the in-flight discovery
   * request rather than spawning redundant network overhead.
   *
   * @returns A Promise that resolves once server metadata is loaded and local
   * session state is hydrated.
   *
   * @throws {Error} If the OpenID Connect discovery request or response parsing
   * fails.
   */
  public async init(): Promise<void> {
    // If already initialized, resolve instantly
    if (this.isInitialized) {
      return;
    }

    // If an init request is already in-flight (due to React re-renders), reuse
    // that exact same promise instead of spawning a new network request.
    if (this.initPromise) {
      return this.initPromise;
    }

    // Create the initialization transaction promise
    this.initPromise = (async () => {
      const response = await oauth.discoveryRequest(this.issuer);
      this.authorizationServer = await oauth.processDiscoveryResponse(
        this.issuer,
        response,
      );

      const storedUser = localStorage.getItem("google_auth_user");
      if (storedUser) {
        try {
          this.currentUser = JSON.parse(storedUser);
        } catch {
          await this.logout();
        }
      }

      this.isInitialized = true;
    })();

    try {
      await this.initPromise;
    } finally {
      // Clear the promise reference so it can re-run if explicitly logged out
      this.initPromise = null;
    }
  }

  /**
   * Initiates the interactive user authentication flow by redirecting the
   * browser to Google.
   *
   * @returns A Promise that resolves once the redirect URL is constructed and
   * the browser navigation is initiated.
   *
   * @throws {Error} If called before the authorization server endpoint metadata
   * is resolved via `init()`.`
   */
  public async login(): Promise<void> {
    await this.init();

    if (!this.authorizationServer.authorization_endpoint) {
      throw new Error(
        "OAuth discovery did not provide an authorization endpoint.",
      );
    }

    const authorizationUrl = new URL(
      this.authorizationServer.authorization_endpoint,
    );
    authorizationUrl.searchParams.set("client_id", this.clientId);
    authorizationUrl.searchParams.set("redirect_uri", this.redirectUri);
    authorizationUrl.searchParams.set("scope", this.scope);

    //  Generate state parameter for CSRF mitigation
    const state = oauth.generateRandomState();
    sessionStorage.setItem("google_auth_state", state);
    authorizationUrl.searchParams.set("state", state);

    if (this.mode === "implicit") {
      const nonce = oauth.generateRandomNonce();
      sessionStorage.setItem("google_auth_nonce", nonce);

      authorizationUrl.searchParams.set("response_type", "token id_token");
      authorizationUrl.searchParams.set("nonce", nonce);
    } else {
      const codeVerifier = oauth.generateRandomCodeVerifier();
      const codeChallenge =
        await oauth.calculatePKCECodeChallenge(codeVerifier);
      sessionStorage.setItem("google_code_verifier", codeVerifier);

      authorizationUrl.searchParams.set("response_type", "code");
      authorizationUrl.searchParams.set("code_challenge", codeChallenge);
      authorizationUrl.searchParams.set("code_challenge_method", "S256");
      authorizationUrl.searchParams.set("access_type", "offline");
      authorizationUrl.searchParams.set("prompt", "consent");
    }

    window.location.href = authorizationUrl.href;
  }

  /**
   * Processes the authentication callback from the browser URL following a
   * Google redirect.
   *
   * @returns A Promise that resolves to the hydrated `AuthUser` profile block.
   *
   * @throws {Error} If cryptographic validation fails, or state tracking
   * parameters are missing.
   */
  public async handleCallback(): Promise<AuthUser> {
    await this.init();

    const expectedState =
      sessionStorage.getItem("google_auth_state") || undefined;
    const expectedNonce =
      sessionStorage.getItem("google_auth_nonce") || undefined;

    const callbackResult =
      this.mode === "implicit"
        ? await this.handleImplicitCallback(expectedState, expectedNonce)
        : await this.handleCodeCallback(expectedState);

    this.currentUser = this.finalizeUserSession(callbackResult);
    window.history.replaceState({}, document.title, window.location.pathname);

    return this.currentUser;
  }

  private async handleImplicitCallback(
    expectedState?: string,
    expectedNonce?: string,
  ): Promise<CallbackResult> {
    const params = new URLSearchParams(window.location.hash.substring(1));

    const returnedState = params.get("state") || undefined;
    if (!expectedState || !returnedState || returnedState !== expectedState) {
      throw new Error("Invalid state in authentication response.");
    }

    const callbackError = params.get("error");
    if (callbackError) {
      const description = params.get("error_description") || "";
      throw new Error(
        `OAuth error: ${callbackError}${description ? ` (${description})` : ""}`,
      );
    }

    sessionStorage.removeItem("google_auth_state");

    const accessToken = params.get("access_token")!;
    const idToken = params.get("id_token") || undefined;
    const expParam = params.get("expires_in");
    const expiresIn = expParam ? parseInt(expParam, 10) : 3600;

    if (!idToken) {
      throw new Error(
        "Protocol violation: Authorization server failed to return an ID token.",
      );
    }

    const claims = decodeJwtPayload(idToken);
    const returnedNonce = claims?.nonce as string | undefined;
    if (!expectedNonce || !returnedNonce || returnedNonce !== expectedNonce) {
      throw new Error("Invalid nonce in ID token response.");
    }

    sessionStorage.removeItem("google_auth_nonce");

    return {
      accessToken,
      expiresIn,
      claims,
    };
  }

  private async handleCodeCallback(expectedState?: string): Promise<CallbackResult> {
    const searchSrc = new URL(window.location.href);
    const params = oauth.validateAuthResponse(
      this.authorizationServer,
      this.client,
      searchSrc,
      expectedState,
    );

    sessionStorage.removeItem("google_auth_state");

    const codeVerifier = sessionStorage.getItem("google_code_verifier");
    if (!codeVerifier) {
      throw new Error("Missing transaction state (code_verifier).");
    }

    const response = await oauth.authorizationCodeGrantRequest(
      this.authorizationServer,
      this.client,
      this.clientSecret
        ? oauth.ClientSecretPost(this.clientSecret)
        : oauth.None(),
      params,
      this.redirectUri,
      codeVerifier,
    );

    const authResponse = await oauth.processAuthorizationCodeResponse(
      this.authorizationServer,
      this.client,
      response,
    );

    const idToken = authResponse.id_token;
    if (!idToken) {
      throw new Error(
        "Protocol violation: Authorization server failed to return an ID token.",
      );
    }

    const claims = oauth.getValidatedIdTokenClaims(authResponse) as Record<
      string,
      unknown
    >;

    sessionStorage.removeItem("google_code_verifier");

    return {
      accessToken: authResponse.access_token,
      refreshToken: authResponse.refresh_token,
      expiresIn: authResponse.expires_in || 3600,
      claims,
    };
  }

  private finalizeUserSession(callbackResult: CallbackResult): AuthUser {
    const id = String(callbackResult.claims.sub || "");
    const email = String(callbackResult.claims.email || "");
    const name = String(callbackResult.claims.name || "");

    const user: AuthUser = {
      id,
      email,
      name,
      accessToken: callbackResult.accessToken,
      refreshToken: callbackResult.refreshToken,
      expiresAt: Date.now() + callbackResult.expiresIn * 1000,
    };

    localStorage.setItem("google_auth_user", JSON.stringify(user));
    return user;
  }

  /**
   * Retrieves a valid access token, automatically managing lifecycle and
   * expiration.
   *
   * If the current token is expired or close to expiring, and a client secret was not provided
   * re-authentication is required.
   *
   * @returns A Promise that resolves to a valid access token string.
   *
   * @throws {Error} If the user is unauthenticated or an implicit session has expired.
   */
  public async getValidAccessToken(): Promise<string> {
    if (!this.currentUser) throw new Error("User is not authenticated.");

    // token is considered expired if it expires within the next 5 minutes.
    if (!isSessionExpired(this.currentUser, 5)) {
      return this.currentUser.accessToken;
    }

    if (this.mode === "implicit") {
      throw new Error(
        "Implicit session expired. Interactive re-auth session required.",
      );
    }

    if (this.currentUser.refreshToken) {
      return await this.refreshAccessToken(this.currentUser.refreshToken);
    }

    throw new Error(
      "Session expired. Refresh token missing; interactive re-auth required.",
    );
  }

  /**
   * Handshakes with Google's token endpoint to execute an automated refresh token grant.
   *
   * @param refreshToken - The long-lived cryptographic token used to request fresh credentials.
   * @returns A Promise that resolves to the newly issued access token string.
   *
   * @throws {Error} If the client secret configuration is missing, or
   * if the runtime network token exchange fails.
   */
  private async refreshAccessToken(refreshToken: string): Promise<string> {
    if (this.mode === "implicit" || !this.clientSecret) {
      throw new Error("Client secret required for refresh workflows.");
    }

    if (!this.authorizationServer) await this.init();

    const response = await oauth.refreshTokenGrantRequest(
      this.authorizationServer,
      this.client,
      oauth.ClientSecretPost(this.clientSecret),
      refreshToken,
    );

    const result = await oauth.processRefreshTokenResponse(
      this.authorizationServer,
      this.client,
      response,
    );
    if (!this.currentUser) throw new Error("User context lost during refresh.");

    const expiresIn = result.expires_in || 3600;
    this.currentUser.accessToken = result.access_token;
    this.currentUser.expiresAt = Date.now() + expiresIn * 1000;

    if (result.refresh_token) {
      this.currentUser.refreshToken = result.refresh_token;
    }

    localStorage.setItem("google_auth_user", JSON.stringify(this.currentUser));
    return this.currentUser.accessToken;
  }

  /**
   * Revokes the current session and purges all local user credentials.
   *
   * @returns A Promise that resolves once the local state cleanup is complete.
   */
  public async logout(): Promise<void> {
    this.currentUser = null;
    localStorage.removeItem("google_auth_user");
    sessionStorage.removeItem("google_code_verifier");
    sessionStorage.removeItem("google_auth_state");
    sessionStorage.removeItem("google_auth_nonce");
  }

  /**
   * Retrieves the currently authenticated user's profile and active session parameters.
   *
   * @returns The active `AuthUser` profile dataset, or `null` if unauthenticated.
   */
  public async getUser(): Promise<AuthUser | null> {
    return this.currentUser;
  }

  /**
   * Evaluates whether the current browser URL contains OAuth 2.0 response parameters.
   *
   * @returns `true` if the URL contains recognizable callback parameters for the configured mode;
   * otherwise `false`.
   */
  public hasCallbackInUrl(): boolean {
    const urlParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.substring(1));

    if (this.mode === "code") {
      return urlParams.has("code") || urlParams.has("error");
    } else {
      return (
        hashParams.has("access_token") ||
        hashParams.has("id_token") ||
        urlParams.has("error")
      );
    }
  }
}
