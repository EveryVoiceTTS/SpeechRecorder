---
sidebar_position: 3
title: Storage options
---

# Storage options

We've designed the EveryVoice SpeechRecorder to allow for multiple possible storage solutions for your audio. The reason we did this is to allow a variety of possibilities that suit your preferences in terms of privacy, ownership, access, and control.

Recordings are saved by the **storage broker**, a server-side function in your
Supabase project (`supabase/functions/storage`). It holds the storage credentials,
so they never reach the browser, and it only hands out upload links to signed-in
[**speakers**](./using/index.md#speaker).

The [setup script](./supabase-setup.md#5-run-the-setup-script) deploys the broker
and the daily snapshot, and sets up Supabase Storage for you. For the other
options, run only the `supabase secrets set` commands below, adding
`--project-ref <supabase_project_ref>`, then run `./setup.sh` again: it checks that every setting
is there. The other commands are for [setting up by hand](./manual-setup.md).

You choose one of four places, with the broker's secrets:

| Option                                          | Good for                                                    | Audio passes through the broker?    | You need                                                                                       |
| ----------------------------------------------- | ----------------------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------- |
| [Supabase Storage](#supabase-storage)           | The simplest start: same project, no other account          | No                                  | Nothing else                                                                                   |
| [S3-compatible storage](#s3-compatible-storage) | AWS S3, Backblaze B2, Cloudflare R2, MinIO                  | No                                  | A bucket, an access key, and CORS settings                                                     |
| [WebDAV](#webdav)                               | Nextcloud, ownCloud, or a server the community already runs | Yes                                 | An account or app password on the server                                                       |
| [Google Drive](#google-drive)                   | A community that already keeps its files in Google Drive    | Uploads: no. Playback and zips: yes | A Google Cloud project, and a [**coordinator**](./using/index.md#coordinator)'s Google account |

Whichever you choose, the recordings are plain WAV files in folders that make sense
without this app (see [How recordings are saved](#how-recordings-are-saved)).

## Supabase Storage

1. In the dashboard, go to **Storage → New bucket** and create a **private**
   bucket, for example `recordings`.
2. Tell the broker which bucket to use, and the folder (prefix) inside it that
   holds this community's recordings:

   ```bash
   supabase secrets set STORAGE_BACKEND=supabase STORAGE_BUCKET=recordings STORAGE_PREFIX=my-community
   supabase functions deploy storage --use-api
   ```

## S3-compatible storage

The broker can instead save to AWS S3, or to any storage with an S3-compatible
API (for example Backblaze B2, Cloudflare R2, MinIO, or Supabase Storage's own
S3 endpoint). The browser uploads and plays recordings through short-lived
links, so the audio doesn't pass through the broker.

1. Create a **private** bucket, and an access key that can read, write, list and
   delete in it.
2. Allow this site's address to `PUT` and `GET` in the bucket's **CORS** settings
   (Supabase's S3 endpoint already allows this).
3. Give the broker the details:

   ```bash
   supabase secrets set STORAGE_BACKEND=s3 STORAGE_BUCKET=recordings STORAGE_PREFIX=my-community \
     S3_REGION=<region> S3_ACCESS_KEY_ID=<key id> S3_SECRET_ACCESS_KEY=<secret>
   # STORAGE_PREFIX may use letters, digits, - _ . and /; anything else becomes _.
   # Leave S3_ENDPOINT out for AWS; set it for other providers, for example
   # https://<supabase_project_ref>.storage.supabase.co/storage/v1/s3 for Supabase's S3 endpoint.
   supabase secrets set S3_ENDPOINT=<endpoint>
   supabase functions deploy storage --use-api
   ```

## WebDAV

The broker can also save to a WebDAV server, such as Nextcloud or ownCloud.
WebDAV has no short-lived links, so recordings pass through the broker on their
way in and out; the server doesn't need any browser (CORS) settings.

1. Create an account (or an app password, where the server offers them) that can
   write to the community's folder.
2. Give the broker the details. `STORAGE_PREFIX` is the folder on the server:

   ```bash
   supabase secrets set STORAGE_BACKEND=webdav STORAGE_PREFIX=speech-recorder/my-community \
     WEBDAV_URL=https://cloud.example.org/remote.php/dav/files/<user> \
     WEBDAV_USERNAME=<user> WEBDAV_PASSWORD=<app password>
   supabase functions deploy storage --use-api
   ```

## Google Drive

The broker can save recordings to a folder in a [**coordinator**](./using/index.md#coordinator)'s Google Drive. A
coordinator connects their Drive once, from the Admin page; the broker keeps the
connection (encrypted, in the project's Vault) and nobody else needs a Google
account. Uploads go straight to Google; playback and zips pass through the
broker.

The app only asks for access to **files it creates**, so it can't see anything
else in that Drive. Recordings count against that account's storage.

First, create a Google Cloud project and a sign-in client for the broker, at
[console.cloud.google.com](https://console.cloud.google.com):

1. **Create a project**: open the project picker at the top, then **New project**.
2. **Turn on the Drive API**: **APIs & Services → Library**, search for
   **Google Drive API**, and press **Enable**.
3. **Set up the sign-in screen**: **Google Auth Platform** (called **OAuth
   consent screen** in older consoles):
   - **Branding**: an app name (for example "EveryVoice SpeechRecorder") and a support email.
   - **Audience**: **External**. Then **Publish app**, so it's **In production**.
     While it's still in "Testing", only the test users you list can connect,
     and the connection stops working after 7 days.
   - **Data access**: **Add or remove scopes**, and add
     `https://www.googleapis.com/auth/drive.file`. Google treats this scope as
     non-sensitive, so the app shouldn't need Google's review.
4. **Create the client**: **Clients → Create client**, type **Web application**.
   Under **Authorized redirect URIs**, add the broker's address:

   ```text
   https://<project-ref>.supabase.co/functions/v1/storage/drive-callback
   ```

   Then copy the **Client ID** and **Client secret**.

Then give the broker the client, and the name of the folder to create in the
coordinator's Drive:

```bash
supabase secrets set STORAGE_BACKEND=drive STORAGE_PREFIX="EveryVoice SpeechRecorder - My Community" \
  GOOGLE_CLIENT_ID=<client id> GOOGLE_CLIENT_SECRET=<client secret>
supabase functions deploy storage --use-api
```

Finally, sign in to the app as a coordinator and go to **Admin → Google Drive →
Connect Google Drive**. Pick the Google account to save to and allow access. The
folder appears at the top of that account's Drive. Until this is done, speakers
can't save recordings.

- Don't move or delete the folder; it can be shared with other people in Drive
  as usual.
- To switch accounts, press **Connect a different account**. The new account
  gets a new, empty folder; recordings already saved stay in the old one.
  Connecting the same account again keeps its folder.
- If access is removed (in the account's Google settings, or because the account
  wasn't used for six months), the Admin page says so; connect again.

## The app's settings

There's nothing to add to `community-config.yaml`: with Supabase sign-in, the app
always saves through the broker. Storage credentials never go in that file, since
it's public. Its only storage setting is whether speakers also keep a copy on their
own computer (Chrome and Edge only):

```yaml
storage:
  device_copy: optional # off (default), optional (speakers choose), or always
```

## How recordings are saved

Each recording is saved as `<prefix>/recordings/<prompt id>/<clip id>.wav`, with a
`<clip id>.json` file beside it describing what was recorded (the prompt text, its
language, dataset and category, the speaker's id, the date, and the audio format).
The JSON file is always written before the audio, so the folder makes sense on its
own, even without this app.

Recordings are large: about 5 MB per minute at 44.1 kHz and 11.5 MB per minute
at 96 kHz. Check your storage backend's storage allowance.

## Daily snapshot

Some of what describes the recordings lives only in the database: review
decisions, corrected text, and the names behind speaker ids. So that the storage
folder stays usable even if this site goes away, the broker writes a snapshot of
it every day at 09:00 UTC to `<prefix>/metadata/snapshot-<date>/`, and keeps the
last 30. The schedule is created by the migrations; it needs a shared secret,
set once:

1. Make up a long random secret, for example with `openssl rand -hex 32`, and
   give it to the broker:

   ```bash
   supabase secrets set SNAPSHOT_SECRET=<the secret>
   ```

2. In the dashboard's **SQL Editor**, store the project's URL and the same
   secret in Vault, where the scheduled job reads them:

   ```sql
   select vault.create_secret('https://<supabase_project_ref>.supabase.co', 'project_url');
   select vault.create_secret('<the secret>', 'snapshot_secret');
   ```

The storage root also gets a `README.txt` describing its folders, for anyone who
finds the files without this app.

To check that the last snapshot worked, look for today's folder in your storage, or
run this in the **SQL Editor** (the database keeps responses for about six hours):

```sql
select status_code, content, error_msg, created
from net._http_response order by created desc limit 5;
```

A `status_code` of 200 means the snapshot was written. An `error_msg` says why the
request failed, for example a missing Vault secret.
