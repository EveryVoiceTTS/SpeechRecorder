/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Learn more at https://developers.cloudflare.com/workers/
 *
 *
 * Why does the client_secret live here and not in the browser?
 *
 * The OAuth 2.0 "authorization code" flow requires a client_secret to prove
 * that the token request comes from your registered app, not an impersonator.
 * If the secret lived in index.html it would be visible to anyone who opened
 * DevTools — they could then exchange auth codes or refresh tokens on behalf
 * of your app. Keeping it in a Cloudflare Worker secret means it never leaves
 * the server side. The browser only ever handles short-lived authorization
 * codes and access tokens, never the secret itself.
 */

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REDIRECT_URI = 'http://localhost:8000/index.html';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Allow cross-origin requests from the local dev front end.
    const corsHeaders: Record<string, string> = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };

    // Preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405 });
    }

    // --- POST /exchange ---
    // Trades a one-time authorization code (plus the PKCE verifier) for
    // tokens. Returns the full response including refresh_token.
    if (url.pathname === '/exchange') {
      let body: { code?: string; code_verifier?: string };
      try {
        body = await request.json();
      } catch {
        return json({ error: 'Invalid JSON body' }, 400, corsHeaders);
      }

      const { code, code_verifier } = body;
      if (!code || !code_verifier) {
        return json({ error: 'Missing code or code_verifier' }, 400, corsHeaders);
      }

      const params = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: REDIRECT_URI,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        code_verifier,
      });

      const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params,
      });

      const tokenData: unknown = await tokenRes.json();
      return json(tokenData, tokenRes.status, corsHeaders);
    }

    // --- POST /refresh ---
    // Trades a long-lived refresh_token for a fresh short-lived access_token.
    // The browser calls this automatically before any Drive API request once
    // the access token has expired (typically after 1 hour).
    if (url.pathname === '/refresh') {
      let body: { refresh_token?: string };
      try {
        body = await request.json();
      } catch {
        return json({ error: 'Invalid JSON body' }, 400, corsHeaders);
      }

      const { refresh_token } = body;
      if (!refresh_token) {
        return json({ error: 'Missing refresh_token' }, 400, corsHeaders);
      }

      const params = new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
      });

      const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params,
      });

      const tokenData: unknown = await tokenRes.json();
      return json(tokenData, tokenRes.status, corsHeaders);
    }

    return new Response('Not found', { status: 404 });
  },
} satisfies ExportedHandler<Env>;

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  });
}
