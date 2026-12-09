---
sidebar_position: 2
title: Setting up Supabase
---

# Setting up Supabase

Each SpeechRecorder deployment needs its own Supabase project, which provides
user accounts (Supabase Auth) and the application database (prompts, clip
records, skips, and review decisions). Audio itself is stored by the storage
backend chosen in `community-config.yaml`, not in the database.

This guide creates a new project, applies the schema, and connects the app to
it.

## Before you start

- **Supabase CLI.** See the
  [installation guide](https://supabase.com/docs/guides/local-development/cli/getting-started).
  On macOS without Homebrew, download the `darwin_arm64` (Apple silicon) or
  `darwin_amd64` archive from the
  [CLI releases page](https://github.com/supabase/cli/releases), check it
  against `checksums.txt`, and put the `supabase` binary on your `PATH`.
- **Direct database access.** `supabase link` and `supabase db push` connect
  to Postgres on ports 5432 and 6543. Some VPNs and firewalls block these
  ports, which shows up as a `Connection timed out` error. Disconnect from the
  VPN, or use a network that allows them.

## 1. Create the project

Create a project in the [Supabase dashboard](https://supabase.com/dashboard)
(**New project**), or with `supabase projects create`. Choose a region close
to the community.

Note two values for later:

- **Project ref**: the 20-letter ID in the dashboard URL
  (`supabase.com/dashboard/project/<ref>`).
- **Database password**: set when creating the project. You can reset it
  under **Project Settings → Database**.

## 2. Apply the schema

The schema lives in `supabase/migrations/`. From the repository root:

```bash
supabase login
supabase link --project-ref <ref>   # asks for the database password
supabase db push                    # applies every migration in supabase/migrations/
```

`supabase migration list --linked` should then show every migration as
applied to the remote database.

:::danger

`supabase db reset --linked` **deletes everything** in the linked project,
including all user accounts, and then reapplies the migrations. Only use it on
a throwaway project, never on one with real recordings or users.

:::

## 3. Deploy the accounts function

People get accounts through invite links instead of signing up themselves, and
Supabase never sends them an email. A small server-side function in this repository
(`supabase/functions/accounts`) creates and manages those accounts. Deploy it once:

```bash
supabase functions deploy accounts
```

If Docker isn't installed, add `--use-api`. Supabase supplies the keys the function
needs; there's nothing to configure. Edge Functions are included in every Supabase
plan, and this one runs once per sign-up, approval, or password reset.

## 4. Turn off self sign-up

Users are created by a coordinator; people can't register themselves. Hosted
Supabase projects allow sign-up by default, and the app's publishable key is
public (it's in `community-config.yaml`), so leaving sign-up on would let
anyone create an account and receive a speaker profile.

In the dashboard, go to **Authentication → Sign In / Providers** and turn off
**Allow new users to sign up**.

`supabase/config.toml` also sets `enable_signup = false`, but that file only
configures a local Supabase stack unless it's pushed with
`supabase config push`.

## 5. Create the first coordinator

The first coordinator is set up by hand. Everyone else is invited from the app (see
step 9).

1. In the dashboard, go to **Authentication → Users → Add user** and create
   the account with an email and password. A database trigger automatically
   gives every new user a `profile` row with the `speaker` role.
2. In the **SQL Editor**, give the account the coordinator role:

   ```sql
   update public.profile
   set roles = array['speaker', 'coordinator']
   where username = 'coordinator@example.org';
   ```

Sign in with that email address. (Invited people sign in with a username instead.)

## 6. Connect the app

In the deployment's `community-config.yaml`, set the `authentication` block to
the project's URL and **publishable** key, found under
**Project Settings → API Keys**:

```yaml
authentication:
  type: supabase
  url: https://<ref>.supabase.co
  publishable_key: sb_publishable_...
```

:::warning

Never put the **secret** (service-role) key in `community-config.yaml`. The
file is served publicly, and the secret key bypasses every access rule in the
database.

:::

### Recording storage

Recordings are saved through a second function, the **storage broker**
(`supabase/functions/storage`). It holds the storage credentials, so they never
reach the browser, and it only hands out upload links to signed-in speakers.
It can save to Supabase Storage in the same project (the simplest choice), to
any S3-compatible storage, to a WebDAV server, or to a coordinator's Google
Drive (see below).

#### Supabase Storage

1. In the dashboard, go to **Storage → New bucket** and create a **private**
   bucket, for example `recordings`.
2. Tell the broker which bucket to use, and the folder (prefix) inside it that
   holds this community's recordings:

   ```bash
   supabase secrets set STORAGE_BACKEND=supabase STORAGE_BUCKET=recordings STORAGE_PREFIX=my-community
   supabase functions deploy storage --use-api
   ```

#### S3-compatible storage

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
   # https://<ref>.storage.supabase.co/storage/v1/s3 for Supabase's S3 endpoint.
   supabase secrets set S3_ENDPOINT=<endpoint>
   supabase functions deploy storage --use-api
   ```

#### WebDAV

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

#### Google Drive

The broker can save recordings to a folder in a coordinator's Google Drive. A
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
   - **Branding**: an app name (for example "Speech Recorder") and a support email.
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
supabase secrets set STORAGE_BACKEND=drive STORAGE_PREFIX="Speech Recorder - My Community" \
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

#### The app's settings

There's nothing to add to `community-config.yaml`: with Supabase sign-in, the app
always saves through the broker. Storage credentials never go in that file, since
it's public. Its only storage setting is whether speakers also keep a copy on their
own computer (Chrome and Edge only):

```yaml
storage:
  device_copy: optional # off (default), optional (speakers choose), or always
```

Each recording is saved as `<prefix>/recordings/<prompt id>/<clip id>.wav`, with a
`<clip id>.json` file beside it describing what was recorded (the prompt text, its
language, dataset and category, the speaker's id, the date, and the audio format).
The JSON file is always written before the audio, so the folder makes sense on its
own, even without this app.

Recordings are large: about 5 MB per minute at 44.1 kHz and 11.5 MB per minute
at 96 kHz. Check your Supabase plan's storage allowance.

#### Daily snapshot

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
   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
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

## 7. Load prompts

Sign in to the app as the coordinator and open **Prompts** in the header. It's
only shown to coordinators. Open the **Upload** tab, then:

1. **Choose a file.** A `.txt` file has one prompt per line. A `.tsv`
   (tab-separated) or `.psv` (pipe-separated) file has one prompt per row and a
   header row with a `text` column, plus optional `secondary_text` and
   `external_id` columns. There's no quoting, so prompts can contain commas and
   quotes freely (but not the separator). CSV isn't supported; save as TSV
   instead. Use `external_id` for an
   identifier from another system, if you need to link recordings back to it.
   The page shows how many prompts it found and previews the first few.
2. **Describe the prompts.** Choose their language and dataset (a batch of
   prompts, such as one file), and optionally a category (a theme or kind of
   prompt, such as "numbers"). Each dropdown lets you create a new entry. A new
   language needs its code (such as `crk`) and name. A new dataset or category
   only needs a name: its id, used in exports, is made from the name ("Farm
   Animals" becomes `farm-animals`) and never changes, even if you rename it.
   If the name has no Latin letters, as in syllabics, you're asked for the id.
3. Select **Add prompts**. Speakers can record them straight away.

An `external_id` can only be used once in a dataset, so a corrected file can be
uploaded again into the same dataset. The page lists, with a few examples, the
prompts that are already there:

- **Same `external_id` and same text:** left as they are.
- **Same `external_id`, different text:** updated to the file's text if you
  tick **Update these prompts**, and otherwise left as they are. Updating works
  like editing a prompt (see below): recordings keep the text that was read.

Prompts without an `external_id` are always added. A file that repeats an
`external_id` is refused.

The **Browse and edit** tab lists existing prompts, and can show only prompts speakers have skipped. Coordinators can edit a prompt's text
and metadata, retire prompts with a reason or make them active again (one at a time, or
several at once with one reason for all), change the language,
dataset, or category of several prompts at once, and read speakers' skip reasons and
suggested corrections. Editing the text of a prompt that has already been recorded or
skipped retires it and creates a new, linked version, so speakers record the corrected
text and existing recordings keep the text they were read from.

The **Datasets** tab lists datasets. Coordinators can retire a dataset (or several at once)
so none of its prompts are offered to speakers, and make it active again later; each
prompt keeps its own status. Editing a dataset changes its name and source, and moves its
prompts to a different language or category, or to a new one created just for that
dataset. Other datasets aren't affected.

You can also add rows with the dashboard's **Table Editor** or **SQL Editor**.
Add them in this order, since each table refers to the ones before it:
`language`, `category` (optional), `dataset`, then `prompt`. For example:

```sql
insert into public.language (id, display_name) values ('en', 'English');

insert into public.dataset (id, name, created_by)
select 'starter', 'Starter prompts', id
from public.profile where username = 'coordinator@example.org';

insert into public.prompt (text, language_id, dataset_id) values
  ('The quick brown fox jumps over the lazy dog.', 'en', 'starter'),
  ('How are you today?', 'en', 'starter');
```

## 8. Reviewers

Give anyone who reviews recordings the `reviewer` role (see step 9). The **Review** page
lists clips that haven't been reviewed yet. A reviewer marks each one **Valid** or
**Invalid** (with an optional reason), or corrects its text to match what the speaker
actually said, which marks it valid. Invalid clips are offered back to the speaker to
record again and aren't exported. Reviewers can filter by language and speaker, and see
who recorded and who reviewed each clip by **display name**, which coordinators choose
when inviting someone (see step 9). Audio playback on the Review page isn't available
yet.

## 9. Adding people

Coordinators manage people on the **Admin** page. No email is sent at any point.

1. **Invite someone.** Enter their display name (shown to reviewers) and roles, and
   choose how many days the link stays valid (7 by default). Copy the link that appears
   and share it with that person, for example by text message or in person. It's shown
   only once, because only a scrambled form of it is stored.
2. **They create their account.** The link lets them choose a username and password.
   Each link works once.
3. **Approve them.** Their account waits as "Waiting for approval" until a coordinator
   selects **Approve**, so a link that ends up with the wrong person can't be used to get
   in. They can then sign in with their username.

On the same page, coordinators can change someone's display name or roles, disable or
re-enable an account (disabling signs the person out straight away, even if they're in
the middle of using the app; their recordings are kept),
cancel unused invites, and **create a password reset link** for someone who has forgotten
their password. Reset links also work once, and expire after 24 hours.

The available roles are `speaker`, `reviewer`, `coordinator`, and `operator`. There must
always be at least one active coordinator, and coordinators can't remove their own
coordinator role.

## Later

If email-based features are ever added (for example, Supabase's own password reset
emails), add the deployed site's
address under **Authentication → URL Configuration** (Site URL and Redirect
URLs) so emailed links point to the right place.
