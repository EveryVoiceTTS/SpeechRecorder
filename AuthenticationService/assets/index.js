// ─────────────────────────────────────────────────────────────────────────────
// CONFIGURATION — update these two constants before opening the page.
// ─────────────────────────────────────────────────────────────────────────────
const GOOGLE_CLIENT_ID =
  "23371649705-f24ajoun61698tkp0mcvnhsrte2ra3t0.apps.googleusercontent.com";
const WORKER_URL = "https://speech-recorder-authentication.speechrecorderdemo.workers.dev";

// Google OAuth constants — no need to change these.
const REDIRECT_URI = "http://localhost:8000/index.html";
const OAUTH_SCOPES = "https://www.googleapis.com/auth/drive.file";
const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";

// Folder Name
const GOOGLE_DRIVE_SHARED_FOLDER_ID = "19l5XztfUSMxIcXNZDRVl8I-wQmpNHJcF";

// ─────────────────────────────────────────────────────────────────────────────
// PKCE HELPERS
// PKCE (Proof Key for Code Exchange) prevents authorization code interception.
// We generate a random string (code_verifier), hash it with SHA-256, and send
// the hash (code_challenge) to Google. When we later exchange the code for
// tokens we prove we hold the original verifier — no secret required in the
// browser.
// ─────────────────────────────────────────────────────────────────────────────

function generateCodeVerifier() {
  // 96 random bytes → 128 base64url chars (well within the 43–128 char range).
  const array = new Uint8Array(96);
  crypto.getRandomValues(array);
  return base64urlEncode(array);
}

async function generateCodeChallenge(verifier) {
  const encoded = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return base64urlEncode(new Uint8Array(digest));
}

function base64urlEncode(buffer) {
  // Standard base64, then make it URL-safe by replacing +, /, and = chars.
  return btoa(String.fromCharCode(...buffer))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

// ─────────────────────────────────────────────────────────────────────────────
// OAUTH FLOW
// ─────────────────────────────────────────────────────────────────────────────

async function startOAuthFlow() {
  const verifier = generateCodeVerifier();
  const challenge = await generateCodeChallenge(verifier);

  // Persist the verifier so we can retrieve it after the redirect back.
  sessionStorage.setItem("pkce_verifier", verifier);

  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: OAUTH_SCOPES,
    code_challenge: challenge,
    code_challenge_method: "S256",
    access_type: "offline", // asks Google to issue a refresh_token
    prompt: "consent", // forces refresh_token even if previously granted
  });

  window.location.href = `${AUTH_ENDPOINT}?${params}`;
}

async function handleAuthCallback(code) {
  const verifier = sessionStorage.getItem("pkce_verifier");
  if (!verifier) {
    setStatus(
      "Error: PKCE verifier missing from sessionStorage. Try connecting again.",
    );
    return;
  }

  setStatus("Exchanging authorization code for tokens via Cloudflare Worker…");

  const res = await fetch(`${WORKER_URL}/exchange`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, code_verifier: verifier }),
  });
  const data = await res.json();

  if (data.error) {
    setStatus(
      `Token exchange failed: ${data.error} — ${data.error_description ?? ""}`,
    );
    return;
  }

  // The refresh_token is long-lived and safe to persist across sessions.
  localStorage.setItem("refresh_token", data.refresh_token);

  // The access_token is short-lived (~1 hour). Keep it only in memory.
  storeAccessToken(data.access_token, data.expires_in);

  // Remove ?code=… from the address bar so a manual refresh doesn't re-use
  // the one-time code (which would fail and confuse the user).
  history.replaceState({}, "", window.location.pathname);

  showRecordingUI();
  setStatus("Connected to Google Drive.");
}

// ─────────────────────────────────────────────────────────────────────────────
// TOKEN MANAGEMENT
// Access tokens expire after ~1 hour. We store the expiry time in memory and
// call /refresh on the worker before any Drive API request if the token has
// expired. The refresh_token itself lives in localStorage and survives page
// reloads.
// ─────────────────────────────────────────────────────────────────────────────

let _accessToken = null;
let _tokenExpiry = 0; // Unix timestamp (ms)

function storeAccessToken(token, expiresIn) {
  _accessToken = token;
  // Subtract 60 s to refresh slightly before actual expiry.
  _tokenExpiry = Date.now() + (expiresIn - 60) * 1000;
}

async function getValidAccessToken() {
  if (_accessToken && Date.now() < _tokenExpiry) {
    return _accessToken;
  }

  const refreshToken = localStorage.getItem("refresh_token");
  if (!refreshToken) throw new Error("No refresh_token in localStorage.");

  setStatus("Access token expired — refreshing…");

  const res = await fetch(`${WORKER_URL}/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  const data = await res.json();

  if (data.error) throw new Error(`Token refresh failed: ${data.error}`);

  storeAccessToken(data.access_token, data.expires_in);
  return _accessToken;
}

// ─────────────────────────────────────────────────────────────────────────────
// RECORDING
// MediaRecorder collects audio chunks while recording. On stop, the chunks are
// assembled into a single Blob which is then uploaded to Drive.
// ─────────────────────────────────────────────────────────────────────────────

let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;

const btnRecord = document.getElementById("btn-record");

btnRecord.addEventListener("click", async () => {
  if (!isRecording) {
    await startRecording();
  } else {
    stopAndUpload();
  }
});

async function startRecording() {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    setStatus(`Microphone access denied: ${err.message}`);
    return;
  }

  audioChunks = [];
  mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm" });

  mediaRecorder.addEventListener("dataavailable", (e) => {
    if (e.data.size > 0) audioChunks.push(e.data);
  });

  mediaRecorder.addEventListener("stop", async () => {
    const blob = new Blob(audioChunks, { type: "audio/webm" });
    stream.getTracks().forEach((t) => t.stop());
    await uploadToDrive(blob);
  });

  mediaRecorder.start();
  isRecording = true;
  btnRecord.innerHTML = '<span class="dot"></span>Stop &amp; Upload';
  btnRecord.classList.add("danger");
  setStatus("Recording…");
}

function stopAndUpload() {
  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    mediaRecorder.stop(); // triggers the 'stop' event above
  }
  isRecording = false;
  btnRecord.textContent = "Record";
  btnRecord.classList.remove("danger");
  btnRecord.disabled = true;
}

// ─────────────────────────────────────────────────────────────────────────────
// DRIVE UPLOAD
// Google Drive's multipart upload lets us send file metadata and binary content
// in a single HTTP request. The boundary string separates the two parts.
// Drive returns a File resource; we extract its id to build a shareable link.
// ─────────────────────────────────────────────────────────────────────────────

async function uploadToDrive(blob) {
  setStatus("Uploading to Google Drive…");

  let accessToken;
  try {
    accessToken = await getValidAccessToken();
  } catch (err) {
    setStatus(`Could not get access token: ${err.message}`);
    btnRecord.disabled = false;
    return;
  }

  const filename = `recording_${Date.now()}.webm`;
  const metadata = JSON.stringify({
    name: filename,
    parents: [GOOGLE_DRIVE_SHARED_FOLDER_ID], // Drive folder ID from the URL
  });
  const boundary =
    "drive_upload_boundary_" + Math.random().toString(36).slice(2);

  // Build the multipart body manually — no FormData, because Drive's multipart
  // endpoint expects a specific Content-Type header with a boundary parameter.
  const metaPart = [
    `--${boundary}\r\n`,
    "Content-Type: application/json; charset=UTF-8\r\n\r\n",
    metadata + "\r\n",
  ].join("");

  const bodyParts = [
    metaPart,
    `--${boundary}\r\n`,
    "Content-Type: audio/webm\r\n\r\n",
  ];

  const encoder = new TextEncoder();
  const textBytes = encoder.encode(bodyParts.join(""));
  const audioBytes = new Uint8Array(await blob.arrayBuffer());
  const closingBytes = encoder.encode(`\r\n--${boundary}--`);

  // Concatenate all byte arrays into one buffer.
  const body = new Uint8Array(
    textBytes.length + audioBytes.length + closingBytes.length,
  );
  body.set(textBytes, 0);
  body.set(audioBytes, textBytes.length);
  body.set(closingBytes, textBytes.length + audioBytes.length);

  let res;
  try {
    res = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": `multipart/related; boundary=${boundary}`,
        },
        body,
      },
    );
  } catch (err) {
    setStatus(`Upload failed: ${err.message}`);
    btnRecord.disabled = false;
    return;
  }

  const file = await res.json();

  if (file.error) {
    setStatus(`Drive API error: ${file.error.message}`);
    btnRecord.disabled = false;
    return;
  }

  const driveUrl = `https://drive.google.com/file/d/${file.id}/view`;
  setStatus(
    `Saved to Drive: <a href="${driveUrl}" target="_blank" rel="noopener">${file.name}</a>`,
  );
  btnRecord.disabled = false;
}

// ─────────────────────────────────────────────────────────────────────────────
// UI HELPERS + PAGE INIT
// ─────────────────────────────────────────────────────────────────────────────

function setStatus(html) {
  document.getElementById("status").innerHTML = html;
}

function showRecordingUI() {
  document.getElementById("btn-connect").style.display = "none";
  document.getElementById("step-auth").style.display = "none";
  document.getElementById("recording-section").style.display = "flex";
}

// Run on every page load — handles both the initial load and the OAuth redirect.
(async function init() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");

  if (code) {
    // We've just returned from Google's consent screen.
    await handleAuthCallback(code);
    return;
  }

  if (localStorage.getItem("refresh_token")) {
    // Already connected from a previous session.
    showRecordingUI();
    setStatus("Ready — press Record to start.");
    return;
  }

  // Not connected yet — show the connect button.
  document
    .getElementById("btn-connect")
    .addEventListener("click", startOAuthFlow);
})();
