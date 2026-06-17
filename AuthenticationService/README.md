# Drive Recorder — educational OAuth 2.0 + PKCE proof-of-concept

Records audio in the browser and saves it to Google Drive.  
Two files: a static `index.html` front end and a `worker.js` Cloudflare Worker that keeps the OAuth client secret off the client.

---

## How it works (overview)

```
Browser                       Cloudflare Worker          Google
  |                                   |                     |
  |-- generate code_verifier -------->|                     |
  |-- redirect to Google consent ---->|-------------------->|
  |<-- ?code=... (redirect back) -----|<--------------------|
  |- POST /exchange {code, verifier}->|                     |
  |                                   |-- POST token req -->|
  |<-- {access_token, refresh_token} -|<-- tokens ----------|
  |                                   |                     |
  |- POST /refresh {refresh_token} -->|                     |
  |                                   |-- POST token req -->|
  |<--- {access_token} ---------------|<-- new token -------|
  |                                   |                     |
  |-- PUT audio blob to Drive API ------------------------->|
```

The browser never sees `GOOGLE_CLIENT_SECRET`. It is stored as a Cloudflare Worker secret and used only server-side.

---

## Step 1 — Create a GCP project and enable the Drive API

1. Go to [console.cloud.google.com](https://console.cloud.google.com).
2. Create a new project (or select an existing one).
3. Navigate to **APIs & Services → Library**.
4. Search for **Google Drive API** and click **Enable**.

---

## Step 2 — Create an OAuth 2.0 client ID

1. Go to **APIs & Services → Credentials**.
2. Click **Create Credentials → OAuth client ID**.
3. Configure the **OAuth consent screen** first:
   - Choose **External** (or Internal if using Google Workspace).
   - Fill in app name, support email, and developer email.
4. Add the scope in Data Access: `https://www.googleapis.com/auth/drive.file`.
5. **Important:** change the publishing status from **Testing** to **In production**.  
     In Testing mode, refresh tokens expire after 7 days; production tokens last indefinitely (until revoked).
4. Back on the **Create OAuth client ID** page:
   - Application type: **Web application**.
   - Under **Authorised redirect URIs**, add: `http://localhost:8000/index.html`
5. Click **Create**. Copy the **Client ID** and **Client Secret** — you'll need both.

---

## Step 3 — Set up the Cloudflare Worker

### 3a. Install Wrangler and log in

```bash
npm install -g wrangler
wrangler login
```

### 3b. Create and configure the worker

```bash
# Create a new worker project
wrangler init worker --no-delegate-c3
cd worker

# Select
# - Hello World example
# - Worker only
# - TypeScript

# Copy worker.js into the project
cp ../worker.js src/index.js   # or replace the generated file with worker.js
```

> If Wrangler generated a `wrangler.toml`, make sure it has `main = "worker.js"` (or wherever you placed the file) and `compatibility_date` set to today's date.

### 3c. Store secrets

These are encrypted at rest; they are never in source control.

```bash
wrangler secret put GOOGLE_CLIENT_ID
# paste your Client ID when prompted

wrangler secret put GOOGLE_CLIENT_SECRET
# paste your Client Secret when prompted
```

### 3d. Deploy

```bash
wrangler deploy
```

Wrangler prints a URL like `https://worker.<your-subdomain>.workers.dev`. Copy it.

---

## Step 4 — Configure and run the front end

1. Open `index.html` in a text editor.
2. At the top of the `<script>` block, set:

   ```js
   const GOOGLE_CLIENT_ID = 'YOUR_CLIENT_ID_HERE';        // from Step 2
   const WORKER_URL       = 'https://your-worker.your-subdomain.workers.dev'; // from Step 3d
   ```

3. Serve the file over HTTP (the OAuth redirect URI must match exactly):

   ```bash
   python3 -m http.server 8000
   ```

4. Open [http://localhost:8000/index.html](http://localhost:8000/index.html).

---

## Step 5 — Expected flow

| What you see | What's happening |
|---|---|
| "Connect Google Drive" button | No `refresh_token` in `localStorage` yet. |
| Google consent screen | Browser redirected with `code_challenge` (SHA-256 hash of the verifier). |
| Redirect back to `localhost` | URL contains `?code=...` — a one-time authorization code. |
| "Exchanging authorization code…" | Browser POSTs `{code, code_verifier}` to `/exchange`; Worker adds the secret and calls Google. |
| Recording UI appears | `refresh_token` saved to `localStorage`; `access_token` held in memory only. |
| Press **Record** | `MediaRecorder` captures `audio/webm` chunks. |
| Press **Stop & Upload** | Token refreshed if needed (via `/refresh`); audio uploaded to Drive as `recording_<timestamp>.webm`. |
| "Saved to Drive: …" with link | File is in your Drive under the `drive.file` scope (visible only to this app). |

Reload the page — the `refresh_token` persists in `localStorage` so you skip straight to the recording UI.

---

## Resetting the demo

```js
// Run in DevTools console to start over
localStorage.removeItem('refresh_token');
location.reload();
```

---

## Security notes for production use

This project intentionally omits several things that a production app would need:

- **Worker authentication** — `/exchange` and `/refresh` have no auth. Add an `Origin` check or a shared secret header.
- **HTTPS everywhere** — use a real domain with TLS instead of `localhost`.
- **Token storage** — `localStorage` is accessible to any JS on the page. Consider `sessionStorage` or an `httpOnly` cookie for the refresh token.
- **Scope minimisation** — `drive.file` only grants access to files created by this app, which is already minimal.
