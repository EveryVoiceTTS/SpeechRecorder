import * as oauth from "oauth4webapi";
import { AuthService, AuthUser, isSessionExpired } from "./types";

type AuthMode = "implicit" | "code";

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
   * concurrently (e.g., during React component strict-mode double renders),
   * subsequent invocations will await the in-flight discovery request rather
   * than spawning redundant network overhead.
   *
   * @returns A Promise that resolves once server metadata is loaded and local
   * session state is hydrated.
   *
   * @throws {Error} If the OpenID Connect discovery request or response parsing
   * fails.
   */
  public async init(): Promise<void> {
    // If already initialized, resolve instantly
    if (this.isInitialized && this.currentUser) {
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
    const authorizationUrl = new URL(
      this.authorizationServer.authorization_endpoint!,
    );
    authorizationUrl.searchParams.set("client_id", this.clientId);
    authorizationUrl.searchParams.set("redirect_uri", this.redirectUri);
    authorizationUrl.searchParams.set("scope", this.scope);

    if (this.mode === "implicit") {
      // Configures Direct Token return bypass path
      authorizationUrl.searchParams.set("response_type", "token");
    } else {
      // Authorization Code Flow configuration
      const codeVerifier = oauth.generateRandomCodeVerifier();
      const codeChallenge =
        await oauth.calculatePKCECodeChallenge(codeVerifier);
      sessionStorage.setItem("google_code_verifier", codeVerifier);

      authorizationUrl.searchParams.set("response_type", "code");
      authorizationUrl.searchParams.set("code_challenge", codeChallenge);
      authorizationUrl.searchParams.set("code_challenge_method", "S256");

      // generates a refresh token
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

    // In implicit mode, params come back in hash segment rather than query strings
    const searchSrc =
      this.mode === "implicit"
        ? new URL(window.location.href.replace("#", "?"))
        : new URL(window.location.href);

    const params = oauth.validateAuthResponse(
      this.authorizationServer,
      this.client,
      searchSrc,
    );

    let accessToken: string;
    let refreshToken: string | undefined;
    let idToken: string | undefined;
    let expiresIn = 3600;

    if (this.mode === "implicit") {
      // Extract properties directly out of URL fragments
      accessToken = params.get("access_token")!;
      idToken = params.get("id_token") || undefined;
      const expParam = params.get("expires_in");
      if (expParam) expiresIn = parseInt(expParam, 10);
    } else {
      // Authorization Code Flow handshake paths
      const codeVerifier = sessionStorage.getItem("google_code_verifier");
      if (!codeVerifier)
        throw new Error("Missing system transaction state (code_verifier).");

      const response = await oauth.authorizationCodeGrantRequest(
        this.authorizationServer,
        this.client,
        oauth.ClientSecretPost(this.clientSecret!),
        params,
        this.redirectUri,
        codeVerifier,
      );

      const result = await oauth.processAuthorizationCodeResponse(
        this.authorizationServer,
        this.client,
        response,
      );

      accessToken = result.access_token;
      refreshToken = result.refresh_token;
      idToken = result.id_token;
      if (result.expires_in) expiresIn = result.expires_in;

      sessionStorage.removeItem("google_code_verifier");
    }

    // Attempt profile retrieval fallback paths if implicit flow doesn't bundle OIDC JWT
    let email = "";
    let name = "";
    let id = "";

    if (idToken) {
      const claims = oauth.getValidatedIdTokenClaims({
        id_token: idToken,
        access_token: accessToken,
        token_type: "bearer",
      })!;
      id = claims.sub;
      email = (claims.email as string) || "";
      name = (claims.name as string) || "";
    } else {
      // Fallback profile lookup if OIDC properties are missing in raw token hashes
      const userInfoRes = await fetch(
        "https://www.googleapis.com/oauth2/v3/userinfo",
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
      if (userInfoRes.ok) {
        const profile = await userInfoRes.json();
        id = profile.sub;
        email = profile.email;
        name = profile.name;
      }
    }

    this.currentUser = {
      id,
      email,
      name,
      accessToken,
      refreshToken,
      expiresAt: Date.now() + expiresIn * 1000,
    };

    localStorage.setItem("google_auth_user", JSON.stringify(this.currentUser));
    window.history.replaceState({}, document.title, window.location.pathname);

    return this.currentUser;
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
      console.log("Access token expired. Refreshing...");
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
    if (this.mode === "implicit") {
      throw new Error("Client secret required for refresh workflows.");
    }

    if (!this.authorizationServer) await this.init();

    const response = await oauth.refreshTokenGrantRequest(
      this.authorizationServer,
      this.client,
      oauth.ClientSecretPost(this.clientSecret!),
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
      return urlParams.has("code");
    } else {
      return (
        hashParams.has("access_token") ||
        hashParams.has("id_token") ||
        urlParams.has("error")
      );
    }
  }
}
