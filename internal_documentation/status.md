# Status — SpeechRecorderUI and StorageAdaptor (basic first version)

**Date:** 2026-12-09 (first written 2026-10-29)
**Scope:** Angular front end (`SpeechRecorderUI/`), the `StorageAdaptor/` package it
consumes (config parsing, the browser's storage adaptors and authentication layer, and
the S3, WebDAV and Google Drive folder code the storage broker shares), the Supabase
project in `supabase/` (migrations, the `accounts` and `storage` Edge Functions, and
database tests), and the docs site in `docs/`.

**Where things stand (2026-12-09):** every page in the PRD's main flows works on
Supabase: invites and accounts, recording (with skip reasons, a picture of each take
and a device copy), prompt upload and management, review (with keyboard shortcuts and
waveforms), usage statistics, and exports. Audio goes through the storage broker to
Supabase Storage, S3, WebDAV or a coordinator's Google Drive; all four have been tried
live. Unit tests, browser tests and database tests run in GitHub Actions (see "CI").
See §6 for the suggested next steps.

**MVP target (decided 2026-10-28, updated 2026-12-02):** everything running on Supabase
(Auth, Postgres as the application database, and an Edge Function storage broker), with
the audio in the storage the broker's secrets choose. Google Drive was parked on
2026-10-28 and brought back as a broker backend on 2026-12-02 (see §3).

**Tooling:** Supabase CLI v2.122.0 (installed at `~/.local/bin/supabase`), linked to
the hosted test project. `supabase start` (a local stack) needs Docker, which can't be
installed on the team's Macs for licensing reasons, so the local stack only runs in
GitHub Actions (`supabase-tests.yml`). The CLI's direct Postgres connection (ports
5432/6543) is blocked on the VPN, but `supabase db query --linked` still works there
because it goes over HTTPS.

**Removed before the repository went public (2026-12-09):** the old React app
(`SpeechRecorderUIArchive/`), the first build's Claude Code prompts (`prompts.md`), and
`internal_documentation/implementation-plan.md`, which this file superseded. "Implementation-plan
open question N" below refers to that plan; it's still in git history. The repository is MIT
licensed (Copyright 2026 National Research Council Canada, top-level `LICENSE`), and the
README acknowledges Heritage Lab's earlier recorder, Common Voice, and the CSTR and BAS
SpeechRecorders.

**Build health (2026-12-08, `SpeechRecorderUI/`):** `ng build` passes. The initial bundle
is 910 kB (914.0 kB after the 2026-12-08 booth display; 912.3 kB after the 2026-12-08 review shortcuts, skip reasons, prompt font and upload matching; 1.05 MB until the unused browser adaptors were removed, 2026-12-08), so the
500 kB warning budget still fires; the error ceiling is 1500 kB. It was
1.29 MB until the app stopped choosing backends in the browser (2026-12-02), which took
the S3 and WebDAV clients out of the bundle. ~~**TODO:** lazy-load the adaptor
backends.~~ No longer needed: the browser only has the broker, memory and device-copy
adaptors now. `ng test` passes: 63 files, 295 tests (2026-12-11, after the config simplifications). `StorageAdaptor/`:
`npm test` passes (11 files, 118 tests, 2026-12-11); `npm run typecheck`, `npm run lint` and
`npm run build` pass. `supabase/functions/storage/` (2026-12-02): `deno check` passes and
`deno test` passes (3 tests), run from the repo root without installing Deno via
`npx -y deno check --no-lock --node-modules-dir=none --config supabase/functions/storage/deno.json supabase/functions/storage/index.ts`
and `npx -y deno test --allow-env --no-lock --node-modules-dir=none --config supabase/functions/storage/deno.json supabase/functions/storage`
(the `--config` brings in the import map the shared WebDAV and S3 code needs).
Not in CI.

**CI:** `.github/workflows/test.yml` runs on every push and pull request, on Node LTS
to match the Dockerfile. `StorageAdaptor`: `npm run typecheck` then `npm test` (Vitest
doesn't type-check, so type errors would otherwise only surface when the UI job's
`postinstall` builds the adaptor). `SpeechRecorderUI`: `npm ci` (which builds the adaptor)
then `ng test`. The StorageAdaptor job also runs `npm run lint`. It does not run the UI
production build. A third job runs the browser tests in `SpeechRecorderUI/e2e/`
(2026-12-08, see below).

**Browser and database tests (2026-12-08, Playwright 1.65.2, pgTAP):**

- `npm run e2e` (in `SpeechRecorderUI/`): 9 Playwright tests of the Record page, with no
  sign-in, memory storage and the mock prompts (`e2e/community-config.e2e.yaml`, served by
  the tests in place of the developer's own config). Chromium's fake microphone plays a
  tone: recording and submitting a batch, the keyboard, the waveform and playing it back,
  the controls staying in place after recording, a too-short take, skipping with a
  configured reason, cancelling a skip, the booth display following the Record page, and the leave warning. Pass locally (about 20 s) and
  in `test.yml` on every push. **FIXME (fixed 2026-12-09):** the booth display test failed
  in CI since 2026-12-09 06:20 UTC: the test config was routed for the main page only, so
  the booth pop-up asked for `community-config.yaml`, which isn't committed (404). Locally
  it found the developer's own copy. The route is now on the browser context.
- `.github/workflows/supabase-tests.yml`, **by hand or after pushes to `main`** (decided
  2026-12-08: branches are merged locally rather than through pull requests, starting
  Supabase takes minutes, and Docker can't be used on the team's Macs for licensing
  reasons, so these never run locally). Run it on a branch before merging with "Run
  workflow" in the Actions tab or `gh workflow run supabase-tests.yml --ref <branch>`;
  it also runs after a push to `main` that changes `supabase/`, the app or adaptor
  source, the tests, or the lock files. It starts a local Supabase,
  which applies every migration from scratch, then:
  - `supabase test db`: pgTAP tests in `supabase/tests/database/`. `00_helpers.test.sql`
    creates a `tests` schema with `create_user`, `sign_in_as` and `sign_out`; the others
    roll back. They cover prompt uploads (`match_uploaded_prompts`, `import_prompts`
    adding, keeping, updating and versioning, coordinators only) and the Record page
    (`recordable_prompt_groups`, `next_prompts` and skips, speakers can't add prompts or
    read others' skips).
  - `npm run e2e:supabase`: the whole path in `e2e-supabase/flow.spec.ts`. A coordinator
    uploads prompts, a speaker records and submits a batch, a reviewer marks a clip valid
    and opens its waveform, and a coordinator exports it. `global-setup.ts` creates one
    account per role and the `recordings` bucket with the service-role key. The broker is
    served with `supabase functions serve` on its default Supabase Storage backend. Its
    signed links use `http://kong:8000`, Supabase's address inside Docker, so the job maps
    `kong` to the runner and forwards port 8000 to 54321 with `socat`.
  - Passing since 2026-12-09 (run 48234243705: 18 database checks; the 4-step flow in
    about 45 s; about 4.5 minutes in all, mostly starting Supabase). First-run fixes:
    the broker's readiness check must POST `{"action":"health"}` (it only takes JSON);
    the flow has no retries, since a retry starts again on a database the first try
    changed; and a reviewed clip leaves the "Not reviewed yet" list after the reload.
    ~~**QUESTION:** CLAUDE.md says not to add CI unless the PRD/ADR calls for it, and neither
    does. The workflow was added with the WebDAV work (PR #22); keep it, and update
    CLAUDE.md/ADR to say so, or drop it?~~ **Partly resolved (2026-12-08):** kept, and extended
    with browser and Supabase tests at the team's request. CLAUDE.md still says not to add CI.

**Git hooks** (2026-10-29): a root `package.json` installs husky, lint-staged, and
commitlint (`npm install` at the root). The pre-commit hook runs Prettier 3.9.5 on staged
files, using each package's own config (`SpeechRecorderUI/.prettierrc`, otherwise
Prettier's defaults). The commit-msg hook enforces Conventional Commits
(`commitlint.config.mjs`). A few files aren't Prettier-formatted yet
(`SpeechRecorderUI/src/main.ts`, `supabase/functions/accounts/index.ts`, and some Docusaurus
files under `docs/`); the hook tidies them the next time they're committed.

**Previous build health:** On 2026-10-28, after `npm ci` in both packages (a fresh checkout was
missing `@supabase/supabase-js` in `node_modules`, even though it was declared in
`package.json`/`package-lock.json`, so builds failed until it was installed):

- `SpeechRecorderUI/` (2026-10-29): `npm run build` passes, with the existing
  initial-bundle budget warning. The initial bundle is 1,097.6 kB (the warning budget is
  500 kB). On 2026-10-29 the production error ceiling was raised from 1.1 MB to 1,500 kB
  (`angular.json`) to make room for now.
  - **TODO:** trim the initial bundle. It has grown as more lazy pages share Angular and
    Material/CDK code (overlay, accessibility), which the build hoists into `main`. The
    S3 SDK, Supabase, and YAML parser are a large share of it and could load later.
  - On 2026-10-30, after replacing the Admin usage section with the analytics tabs,
    `npm run build` still passes with the same warning. The initial bundle is unchanged
    (1.10 MB): ECharts loads in its own lazy chunk (561 kB raw, about 161 kB transferred),
    only when a chart is shown.
  - `ng test` passes: 43 files, 151 tests, none skipped.
  - On 2026-10-30, after the visual restyle (theme, fonts, dark mode), `npm run build`
    (production) still passes with the same warning; global styles are 14.6 kB.
    `ng test` still passes (43 files, 152 tests, including one for the Review page's
    pressed decision buttons).
- `StorageAdaptor/`: `npm test` passes (9 files, 89 tests); `npm run typecheck` and
  `npm run build` are green. **`npm run lint` fails with 1 error:** unused `credentials`
  parameter in `src/auth/no-op-authentication-provider.ts:27`.
- **Dependency security update (2026-11-13):** `npm audit` reported 57 vulnerabilities
  (5 critical, 15 high) after `npm ci`; it now reports **0 in both packages**. npm is
  12.2.2 (`packageManager` updated). Changes: `npm audit fix` in both packages; Angular
  22.0.6 → 22.2.6 (CDK/Material/CLI/build 22.2.7) via `ng update`; Vitest and
  `@vitest/coverage-v8` → 4.1.12. Afterwards `ng build` passes with the same budget
  warning (initial bundle 1.12 MB), `ng test` passes (43 files, 152 tests), StorageAdaptor
  `build` and tests (89) pass, and lint shows only the existing error above.
  - **FIXME:** both `package.json` files carry an npm `overrides` entry forcing
    `minimatch@^11.0.8` under `@typescript-eslint/typescript-estree`. The fix for
    GHSA-g3hv-75wg-m249 is only in minimatch 11.0.1+, and typescript-eslint (8.72.2,
    the latest) still asks for `^10`. Remove the override once typescript-eslint
    allows minimatch 11.

## 1. What's implemented

**Scaffold** — Angular 22 workspace via `ng new` (standalone, zoneless, SCSS, no SSR/static SPA, routing), Angular Material throughout. `angular.json` uses `@angular/build:application`; no `server.ts`.

**Visual theme** (2026-10-30, `src/styles.scss`) — a calm, warm Material 3 theme for an
open-source language project, done entirely through Material's theming API and
`--mat-sys-*` tokens (no `::ng-deep`, no `!important`):

- **Colour:** palettes generated by `ng generate @angular/material:theme-color` into
  `src/_theme-colors.scss` from three seeds: spruce green `#2E6B5E` (primary), berry
  `#6E4A73` (tertiary), and a near-neutral grey `#848483` (neutral, for page backgrounds:
  `#faf9f8` light, `#121413` dark; a warmer `#86837E` read as too cream).
  Re-run the command (recorded in `styles.scss`) to change the palette.
- **Light and dark mode** follow the operating system (`color-scheme: light dark`), and
  the generated high-contrast colours apply under `prefers-contrast: more`.
- **Type:** Atkinson Hyperlegible Next (`@fontsource-variable/atkinson-hyperlegible-next`
  5.3.0, self-hosted, OFL; added to `third-party-notices.txt`) for all UI text, at 16px
  body size; prompts stay in BC Sans. Roboto is no longer loaded.
- **Shape and focus:** density 0; outlined cards with the large corner and a light
  outline; card subtitles as supporting text; `mat.strong-focus-indicators()` for
  visible keyboard focus everywhere.
- **Applied so far** to the app shell (toolbar rule, active link as a filled pill) and
  the Record page: the filters as one line in a tinted panel at the top; then the prompt
  and record controls, each a fixed height; keyboard shortcuts and Microphone details
  below; and progress and Submit in a bar stuck to the bottom of the window (2026-12-08,
  see the Record feature). The record button is primary-filled and turns red while
  recording, and prompt lines are balanced with room for diacritics.
- **Rolled out to the other pages** (2026-10-30). The data pages (Prompts, Review,
  Admin, My activity, Export) keep their full-page card, but a global `app-page-card`
  class removes its outline and fill (card tokens), so the title sits on the page as a
  real `<h1 mat-card-title>` in headline size, and tables, tiles and banners aren't
  boxes within a box. Sign-in pages (login, join, reset) and Access denied keep a
  visible card. Hint and status text is at least 14px, form-field hints included
  (`mat.form-field-overrides`). Status pills, notice banners and chart swatches use
  `--mat-sys-corner-*` tokens instead of hand-set radii. Card subtitles have normal
  letter-spacing.
- **Highlight colours:** filled highlights use one colour, the theme's
  `secondary-container`. That covers the active nav link, the pressed Review decision,
  and the "Active" (People) and "Valid" (Review) pills, which used to be the brighter
  `primary-container`. Other pills keep their own meanings: tertiary for pending or
  notes, error for invalid, and grey for disabled or not reviewed.
  - **TODO:** the data views (tables, pills, dialogs, charts) were restyled from the
    code. They couldn't be checked visually without a Supabase project with data, so
    they still need a look on a real instance.

**StorageAdaptor dependency wiring** — `SpeechRecorderUI/package.json` depends on
`@speech-recorder/storage-adaptor` via `file:../StorageAdaptor`; `npm start` builds the
adaptor and runs its watcher alongside `ng serve`. (Resolves implementation-plan open
question 16.) The dev server has `"prebundle": false` in `angular.json` (`serve.options`).
Without it, Vite caches a pre-bundled copy of the adaptor and never refreshes it when
`StorageAdaptor/dist` changes, so adaptor edits don't appear in the running UI. Excluding
only the adaptor from prebundling does not work: Vite then fails to resolve the adaptor's
own dependencies (`webdav`, `valibot`, …), which live only in `StorageAdaptor/node_modules`.
The cost is slower dev rebuilds, since Angular and Material are rebundled too.

**Community config** (`src/app/core/services/config.ts`) — `ConfigService.load()`
fetches `community-config.yaml` at startup and validates it with
`parseCommunityConfig()` from the StorageAdaptor package, exposing community/recording,
authentication, and storage sections separately. QAT builds (`NG_BUILD_CONFIG=qat`) can
override the config path via a `?communityConfig=` query parameter.

**Startup errors** (`src/app/core/startup-error.ts`, 2026-12-09). If the app can't start
(the config is missing or invalid, or a production build has no sign-in), `main.ts`
shows the reason in place of the app, as plain HTML (Angular isn't running), with a
link to the docs when there's one. Before, the page stayed blank. Production builds
refuse `authentication: { type: none }` (decided 2026-12-09, §5) and link to the
Supabase setup guide.

**Storage adaptor composition** (`src/app/core/storage/provide-storage-adaptor.ts`;
changed 2026-12-02). `community-config.yaml` no longer chooses a storage backend, and
holds no storage credentials:

- With Supabase sign-in, recordings always go through the storage broker
  (`BrokerStorageAdaptor`). The broker's secrets choose where they're kept.
- Without it (`authentication: none`, development only), they go to memory and are
  gone on reload.
- The old `backend` and `local_backup` keys are refused at startup, with a message
  pointing to their replacements.
- **Device copy** (`storage.device_copy`): `off` (default), `optional` or `always`.
  `DeviceCopyStorageAdaptor` also saves each batch to a folder on the speaker's
  computer (`LocalStorageAdaptor`) whenever `DeviceCopyService.active()` says so,
  checked on every save. The device copy and the upload run at the same time, so the
  upload never waits for it (the device copy is started first, because choosing a
  folder must follow the click). **A batch only counts as saved once the upload
  works:** if only the upload fails, the speaker sees "Couldn't upload your recordings
  (…), but a copy was saved on this computer. Try submitting again." and the batch stays
  on screen. If only the device copy fails, the batch is saved and the failure is just
  logged (**TODO:** tell the speaker).
  - **Fixed (2026-12-02):** this used `TeeStorageAdaptor`, which reports success when
    only the local copy was written and queues the upload for later. With the device
    copy on, a failed upload showed no error, and `clip_record` rows were inserted for
    audio that never reached storage. The queued retry could never work with the broker
    either, since it refuses clips that already have rows. `TeeStorageAdaptor` and
    `LocalStorageAdaptor`'s retry queue are no longer used by the app. With `optional`, the
    Record page footer shows "Also save a copy on this computer" (`device-copy-toggle`),
    remembered per device in `localStorage`. Browsers without folder access (Firefox,
    Safari) get a note instead of a failure. The status icon reports the remote storage.
  - **Per-clip JSON** (2026-12-08): the device copy writes each clip's audio and the
    same `recordings/{promptId}/{clipId}.json` as the broker, built by one shared
    function (`StorageAdaptor/src/clip-metadata.ts`: `clipMetadata`, `clipPaths`, which
    the broker imports by path too). The JSON records the prompt as the speaker saw it,
    so `ClipRecord` now carries the prompt (`prompt: PromptShown`). Saving a clip again
    overwrites its two files, so a resubmitted batch no longer adds duplicate entries.
    The old `metadata/clips-{speaker}.json` file isn't written any more.
  - Tried in a browser (2026-12-02): the device copy was written in Chrome.

**Storage broker, first version** (2026-12-02; ADR-001 amendment):

- `supabase/functions/storage` (Edge Function, service-role key) with three actions:
  - `upload`, for active speakers: writes each clip's
    `{prefix}/recordings/{prompt_id}/{clip_id}.json` first, then returns a signed PUT
    link for the `.wav`. Prompt details come from the database, the speaker id from
    the session; the browser supplies only the clip id, duration, sample rate and time.
    Clips that already have a `clip_record` row are refused.
  - `download`, for reviewers and coordinators: a 5-minute signed link to a clip's audio.
  - `health`: checks the bucket is reachable.
- **Fixed (2026-12-02):** the first browser run got a 500 from every upload. The
  service role had no `select` on `prompt` or `clip_record` (this project doesn't
  grant new tables automatically, as found for `accounts`).
  `20261202120000_storage_broker_grants.sql` grants them; applied to the scratch pad
  with `supabase db push` on 2026-12-02. The 10 `clip_record` rows that run left behind
  (rows for audio that was never uploaded, see the device copy fix) were deleted.
- **Faster** (2026-12-02, after a browser test felt slow). The broker now:
  - checks the sign-in token locally with `getClaims()` (asymmetric signing keys)
    instead of asking the Auth server;
  - makes one `has_role()` call, which also requires an active account, instead of
    a separate `is_active()` (still used for `health`);
  - looks up existing clips and prompts at the same time;
  - writes each clip's JSON and signs its upload link at the same time. The link is
    still only returned once the JSON is written.
    Not measured before or after. **TODO:** time a batch in the browser's Network tab.
- **Upload progress:** `batchSaveRecordings()` takes an optional progress callback.
  The broker adaptor reports each finished clip, and the Record page's submit button
  shows "Uploading 2 of 5…" (`ClipService.uploadProgress`).
- Configured with the function secrets `STORAGE_BACKEND`, `STORAGE_PREFIX` and the
  backend's own secrets.
- **Backends** (2026-12-02, `supabase/functions/storage/backends/`): one
  `StorageBackend` interface (write a small text file, an upload link, read links,
  list, remove, health), with paths relative to the community's root. The broker and
  exports only use that interface. Chosen by `backends/select.ts`:
  - `supabase` (default): Supabase Storage in this project, `STORAGE_BUCKET`. Deployed
    after the refactor; the snapshot ran unchanged (64 clips).
  - `s3`: any S3-compatible storage (`S3_REGION`, `S3_ACCESS_KEY_ID`,
    `S3_SECRET_ACCESS_KEY`, optional `S3_ENDPOINT`, `STORAGE_BUCKET`), path-style
    addresses. Uses **`S3Folder` from the StorageAdaptor package** (below), the S3
    code from the former browser `S3StorageAdaptor`, on the AWS SDK (2026-12-02: it had its own `aws4fetch` code before). Upload and read links
    are presigned, so audio doesn't pass through the broker; `readLink` checks the
    file exists first (HEAD), zip plans don't. Listing follows every page. The client
    only adds checksums where S3 requires them, for S3-compatible services and so an
    upload link isn't tied to particular bytes. Loading the AWS SDK didn't change
    the broker's start-up time (first request after a deploy about 1.2–1.5 s with or
    without it, measured 2026-12-02). The bucket needs a CORS rule for the app.
    **FIXME (fixed 2026-12-08, broker version 22):** "Prepare zip" failed with "couldn't
    reach the storage broker". After writing the export, the broker checks its five files
    at once (HEAD); on Supabase's runtime the SDK's default Node `http` handler threw
    "unexpected end of file" on a HEAD reply, outside any await, crashing the function
    (503, no reply). The broker now passes `FetchHttpHandler` (`@smithy/fetch-http-handler`,
    already an SDK dependency) through the new `requestHandler` setting of `newS3Client`.
    Couldn't be reproduced with a local Deno; **confirmed working live** after the fix
    (2026-12-08).
    **Tried live (2026-12-08)** against Supabase Storage's S3 endpoint on the test
    project: recording, playback and export work. **FIXME (found 2026-12-09):** the first
    daily snapshot on S3 ran at 09:00 UTC, but the database stopped waiting for the
    broker's reply after pg_net's default 5 s ("Timeout of 5000 ms reached"), so we
    can't tell from the database whether it finished. Migration
    `20261209120000_snapshot_timeout.sql` makes the job wait up to 5 minutes; once it's
    applied, check the next run (2026-12-10, 09:00 UTC) in `net._http_response`, and the
    bucket's `metadata/` folder. It's the only part of the S3 backend that lists and
    deletes.
  - `webdav` (2026-12-02): `backends/webdav.ts` (`WEBDAV_URL`, `WEBDAV_USERNAME`,
    `WEBDAV_PASSWORD`; the folder is `STORAGE_PREFIX`). Uses **`WebDAVFolder` from the
    StorageAdaptor package** (below). Audio passes through the broker by transfer links.
    **Tried live by Delasie (2026-12-08)**, while reviewing PR #28.
  - `drive` (2026-12-02): `backends/drive.ts`, a coordinator's Google Drive. Uses
    **`GoogleDriveFolder` from the StorageAdaptor package** (below), with an access
    token from the coordinator's saved connection. Uploads: the broker starts a
    resumable upload for each clip (passing the app's `Origin`, so Google allows the
    browser) and returns its session address, so audio goes straight to Google.
    Reads go through the broker by transfer links. `STORAGE_PREFIX` names the folder
    created at the top of the coordinator's Drive. **Tried live** (locally, then on the
    test project, 2026-12-02 to 2026-12-08): connecting, recording and playback
    work, including hours later, once the hourly access token had to be renewed,
    and on other computers and browsers.
  - **Connecting Google Drive** (`backends/google-drive-connection.ts`, decided
    2026-12-02: the coordinator connects once, the server keeps the token). The Admin
    page's "Google Drive" section (`features/admin/drive-connection/`, coordinators,
    only when `STORAGE_BACKEND=drive`) asks the broker (`drive_connect`) for Google's
    sign-in address; Google sends the coordinator back to the broker's
    `/drive-callback`, which swaps the code for a refresh token, creates the folder
    (or keeps it, for the same account), saves the connection and returns to the Admin
    page with `?drive=connected|cancelled|not_allowed|failed`. Before saving, it checks the person who started the sign-in is still an active coordinator. Scope `drive.file` (only files the
    app creates) plus `openid email` for the account name. The sign-in `state` is a
    signed, 10-minute token (`backends/signed.ts`, now shared with transfer links;
    each token names its purpose). The refresh token is kept in **Supabase Vault**;
    the `storage_connection` table (migration `20261202150000_storage_connection.sql`)
    points at it, and only the service role can read either (checked: anonymous
    callers are refused). Access tokens are cached while the function stays warm.
    The section shows the connected account, and a warning when the connection has
    stopped working (`drive_status` also runs the health check). Setup steps (Google
    Cloud project, consent screen published to production, client with the redirect
    address) are in `docs/docs/storage.md` → "Google Drive". Deployed to the
    test project (still on Supabase Storage); a forged sign-in state gets 400.
- **Shared storage code** (decided 2026-12-02: reuse Delasie's adaptors as much as
  possible, split so the broker can use them). The connection and file operations of
  `WebDAVStorageAdaptor` moved into `StorageAdaptor/src/webdav-folder.ts`
  (`WebDAVFolder`, `statusForError`); the adaptor keeps its batching, per-speaker
  metadata and locking, and its 17 tests pass unchanged. Shared files import nothing else
  from the package, so the broker loads them by path (`../../../../StorageAdaptor/src/…ts`)
  with `webdav` mapped in `supabase/functions/storage/deno.json`. Checked 2026-12-02:
  `functions deploy --use-api` uploads the shared file, and the deployed broker runs.
  The browser adaptors themselves were removed on 2026-12-08 (below).
  For Google Drive, Delasie's Drive API methods moved into
  `StorageAdaptor/src/google-drive-folder.ts` (`GoogleDriveFolder`), and
  `GoogleDriveStorageAdaptor` now **extends** it, keeping its popup sign-in and
  per-speaker metadata, so its 12 tests (which spy on those methods) pass unchanged.
  Three fixes in the moved code: `updateFile` sends the raw bytes instead of base64
  read with `FileReader` (browser-only, a third bigger); the clean-up after a failed
  upload deletes at `/drive/v3/files/{id}` (it used the upload address); and
  `getOrCreateFolder` reuses the first folder with the name when Drive has several,
  instead of creating another. New path-based methods for the broker (`folderAt`,
  `writeAt`, `readAt`, `listAt`, `deleteAt`, `startUpload` for a resumable upload
  session the browser can use, `createRootFolder`), tested with msw.
  For S3 (2026-12-02), Delasie's client set-up, write, read and health check moved
  into `StorageAdaptor/src/s3-folder.ts` (`S3Folder`, `newS3Client`), which
  `S3StorageAdaptor` now uses; its 9 tests pass unchanged. One fix in the moved code:
  `write` now awaits the upload, so its error logging runs (it returned the promise
  from inside `try`). New for the broker: `exists`, `uploadLink`, `readLink`
  (presigned with `@aws-sdk/s3-request-presigner`, added to the package at the
  client's version), `list` and `remove`. The broker maps the AWS SDK packages in
  `deno.json`.
  The architecture is drawn in the "Speech Recorder storage architecture" artifact.
- **Browser adaptors removed** (decided 2026-12-08). `S3StorageAdaptor`,
  `WebDAVStorageAdaptor` and `GoogleDriveStorageAdaptor` and their tests are gone from
  the StorageAdaptor package; the app had saved only through the broker since
  2026-12-02. What was removed, and why:
  - saving from the browser, which needed storage credentials there;
  - the per-speaker metadata file (read, extended and rewritten on every save, so
    two tabs or devices could lose clips), replaced by the broker's per-clip JSON;
  - WebDAV's write queue and locking, only needed for that file;
  - Drive's popup sign-in (implicit grant, tokens in `sessionStorage`), replaced by
    the coordinator's one-time connection; and Drive's folder set-up on start, since
    the broker creates folders as needed;
  - the adaptors' status tracking, now the broker's health check;
  - the S3, WebDAV, Google Drive and `google` sign-in config schemas (`config.ts`),
    which nothing read any more; a config with `authentication: { type: google }`
    is now refused;
  - four `GoogleDriveFolder` methods only that file used (`driveGetFileMeta`,
    `driveGetFileData`, `readTextFile`, `readJsonFile`).
    Kept: `S3Folder`, `WebDAVFolder` and `GoogleDriveFolder`, which hold Delasie's storage
    code and run in the broker. Tests that exercised that code moved with it (S3 health,
    write, read and prefix tests; Drive's read-only-access check). The old React app in
    `SpeechRecorderUIArchive/` imported these adaptors and no longer builds; it isn't
    built in CI and is kept for reference only.
- **Transfer links** (`backends/transfer.ts`, 2026-12-02): for storage without signed
  links (WebDAV; Drive playback), the broker hands out links to itself
  (`?transfer=<token>`): path, method and expiry, HMAC-signed with the service-role key.
  GET passes the browser's `Range` header on, so seeking works. Body size checked
  2026-12-08: the broker read 10 MB bodies in under 3 s, and the longest clip allowed
  (30 s at 96 kHz) is about 5.8 MB. `verify_jwt = false` in `config.toml`, because
  the function checks the session itself.
- `BrokerStorageAdaptor` (StorageAdaptor package), used whenever the app signs in with
  Supabase. It uploads the audio to
  the signed links and reports broker errors to the storage status icon. Its
  `getRecordingUrl()` is ready for review playback, but nothing calls it yet.
- The Storage options page (`docs/docs/storage.md`; in the setup guide until 2026-12-10) covers the
  bucket, the secrets and the deploy.

**S3 backend tested live against Supabase Storage** (2026-12-02), through its
S3-compatible endpoint (`https://<ref>.storage.supabase.co/storage/v1/s3`,
`force_path_style: true`), bucket `recordings-test`, from Node with the real adaptor:

- The health check passes.
- Two batches wrote `{prefix}/recordings/{prompt_id}/{clip_id}.wav` and one
  `{prefix}/metadata/clips-{speaker_id}.json`, and the second batch appended to it.
- The WAV came back byte-for-byte identical.
- The endpoint's CORS preflight allows the browser's PUT/HEAD/GET (`*` origin).
- Wrong credentials used to report `Unknown: UnknownError` (HEAD responses have no
  body); the S3 health check now says "authentication failed: check the access key,
  secret and region", or that the bucket wasn't found.
- The test objects were deleted afterwards.
- **Browser run passed** (2026-12-02): a speaker recorded and submitted a batch, the
  files and `clip_record.storage_path` matched, and the status icon showed bad keys and
  offline correctly.
  This used temporary, full-access S3 keys in the git-ignored local config. The app no
  longer reads them, so they should be deleted from the config and revoked in the
  dashboard.

**WebDAV browser adaptor** (`StorageAdaptor/src/webdav-storage-adaptor.ts`): removed
2026-12-08 with the other browser adaptors. WebDAV now goes through the storage broker
(`backends/webdav.ts`), using `WebDAVFolder`.

**Domain models** (`src/app/core/models/`) — `Prompt`/`PromptFilter`/`PromptFilterOptions` (shaped like `next_prompts` rows), `ClipRecord`/`RecordedTake`/`MAX_SKIP_REASON_LENGTH`, `ReviewDecision`/`ReviewStatus`, `RecordingSession`/`DEFAULT_BATCH_SIZE`, `ExportFormat`/`ExportOptions`/`ExportResult`, `CommunityConfig`.

**Core services** (`src/app/core/services/`):

- `PromptService` — `nextPrompts(filter, count, excludeIds)` calls Supabase's `next_prompts` (so recorded, skipped, and retired prompts are left out server-side), and `filterOptions()` reads the `language`, `dataset`, and `category` tables. `recordableFilterOptions()`, for the Record page, keeps only those used by an active prompt in an active dataset (Supabase's `recordable_prompt_groups`, decided 2026-12-08), so languages and categories left empty, by a typo, a failed upload or prompts moved elsewhere, don't lead speakers to "no prompts left". Coordinator and reviewer pages still list them all. Without Supabase (`authentication: { type: none }`) it serves 10 mock prompts from `mock-prompts.ts`.
- `ClipService` — `submitRecordings()` saves a batch's audio through the configured `StorageAdaptor`, then inserts one `clip_record` row per take. `skipPrompt()` inserts a `prompt_skip_record` row, trimming the reason to 150 characters. Without Supabase, only the audio is saved.
- `AudioRecorderService` — records **lossless 16-bit mono WAV at the configured `recording.sampling_rate`** (decided 2026-10-29). It captures raw samples through an `AudioWorklet` at the device's own rate, then resamples with an `OfflineAudioContext` when recording stops, and encodes with `core/audio/wav.ts` (`encodeWav`). Converting afterwards avoids Firefox's refusal to connect a microphone to a context at a different rate. The browser's echo cancellation, noise suppression, and automatic gain are turned off, so the voice is recorded unprocessed for TTS data. It replaced `MediaRecorder`, which produced compressed WebM/Opus or MP4 audio at the device's rate, saved under a `.wav` name. There's also an `AnalyserNode`-based level meter, and the duration comes from the sample count.
  - **Never upsamples** (decided 2026-10-29). The capture context runs at the microphone's own rate (`getSettings().sampleRate`), not the output device's, so the browser doesn't convert the input. That falls back to the default rate if the browser doesn't report it. Files are saved at the lower of that rate and the configured one, and each clip stores its true rate. The microphone and its rate are re-read for every recording, so a newly connected audio interface or a changed system rate is picked up on the next take. The browser uses the system's default input device; there's no microphone picker.
  - **Microphone details** (Record page button, `microphone-details-dialog`): a sanity check showing the input device, its reported rate, the capture rate, the saved format and rate, the channel count, and whether echo cancellation, noise suppression, and auto gain are really off (as the browser applied them). It warns when files are saved below the configured rate. "Check microphone" reads the details without recording.
  - ~~**QUESTION:** a speaker whose microphone is below the configured rate produces lower-rate clips, so the dataset can have mixed rates. Block recording, flag those clips, or resample at export? (`audio-recorder.ts`)~~ **Decided (2026-12-09):** keep recording; the Record page tells the speaker (`savedBelowConfiguredRate`), and exports count clips per sample rate (shown after an export, and in `export.json` and the README).
  - **Partly done (2026-12-08):** the Playwright tests record in Chromium with its fake microphone, so capture works end to end in a real browser. **TODO:** test resampling between real rates (jsdom has no Web Audio). `encodeWav` is unit-tested, and its output was checked with Python's `wave` module and `afinfo`. The microphone details and the never-upsample rule are tested with a stubbed microphone and `AudioContext`.
- `injectSupabaseClientIfConfigured()` (`src/app/core/supabase/`) — the Supabase client when the community uses Supabase, otherwise `null`.

**Record feature** (`src/app/features/record/`) — the full PRD 5.1 flow, modelled on CommonVoice:

- **A layout that stays still** (2026-12-08). The page no longer moves between prompts or when recording starts and stops:
  - The prompt card has a fixed height (`clamp(12rem, 30dvh, 17rem)`). Longer prompts get a smaller text size instead of a taller card (decided 2026-12-08): four sizes picked by character count (up to 60, 140, 240, then longer). A 289-character prompt fits at desktop and phone widths; anything longer scrolls inside the card.
  - The controls under it keep one height in every state: the big record button (or, while recording, the stop button) with a message line, or the player once there's a take. "Skip this prompt" is always there (disabled while recording), and the "too short" message has a reserved line.
  - Skipping asks for its reason in a pop-up (decided 2026-12-08) instead of opening a form on the page.
  - The filters are one line saying what's chosen, with "Change filters" to open the full form. When they lock, the same button stays (greyed, with a lock, and a tooltip saying why), so the line keeps its size.
  - The batch's progress and **Submit recordings** sit in a bar stuck to the bottom of the window (decided 2026-12-08). On a phone the boxes take one row, with the count and Submit on the next.
  - `scrollbar-gutter: stable` (`styles.scss`) keeps pages from shifting sideways when a scrollbar appears.
  - Checked by measuring the controls' position in each state with Playwright at 1280 × 860 and 390 × 844. On a phone, the help row below the controls still moves down when a take's three buttons wrap onto two lines.
- Filters for language (defaulting to the community's language), dataset, and category, plus a "Random order" toggle that's on by default (step 3). Filters lock while the batch has recordings.
- A batch of up to 5 prompts, shown as CommonVoice-style rounded status boxes in the bottom bar: outlined when not recorded, tonal when recorded but not accepted, and filled with a check once accepted. A ring marks the current one. Clicking a box goes to that prompt.
- Large prompt text, with secondary text if there is any, and a note when an earlier recording was rejected in review (`previouslyRecorded`). Prompt text is set in **BC Sans** (`@bcgov/bc-sans` 2.1.2, added 2026-10-29), which supports the characters of Indigenous languages in British Columbia. It's loaded globally in `angular.json`, and only the regular weight is downloaded, when prompt text is shown. A global `prompt-text` class (`src/styles.scss`) applies it everywhere prompt text appears: the Record page; the Prompts table, upload preview, edit dialog, skips, and history; and the Review page with its correct-text and invalid dialogs.
  - **Community prompt font** (2026-12-08): `community.prompt_font` in `community-config.yaml` (`family`, and `url`: a font file relative to the config file) replaces BC Sans, for writing systems it doesn't cover, such as syllabics. `core/prompt-font.ts` registers it with the `FontFace` API (downloaded only once prompt text is shown) and sets `--app-prompt-font`; BC Sans stays the fallback. One font for the whole site: a per-language font was left out until a community needs one (decided 2026-12-08).
  - ~~**TODO:** add a third-party notices file to the built app.~~ **Resolved:** production and QAT builds now serve `third-party-notices.txt` (from the `postbuild` script, `scripts/write-third-party-notices.mjs`). It's Angular's generated `3rdpartylicenses.txt` (normally written outside the served `browser/` folder) plus the license files it misses, notably BC Sans's SIL Open Font License.
- Record → stop → listen back → **Accept** or **Re-record**, then the next unaccepted prompt appears automatically (steps 5-8). Recordings under the minimum duration are rejected. The record button is large (80 px) and round. While recording it turns red, its ring grows and shrinks with the microphone level (replacing the thin level bar, 2026-12-08), and "Recording 0:03 of 0:15" counts towards `max_clip_duration_ms`. Only "Recording" is announced to screen readers, not the ticking clock.
- Skip with an optional reason (up to 150 characters), in a pop-up (`skip-prompt-dialog`, 2026-12-08; it was a form on the page). The reasons come from the community config: `recording.skip_reasons` (a list, shown as radio buttons; none by default) and `recording.allow_other_skip_reason` (adds "Other" with a text box; on by default, so a config without reasons keeps the plain text box). "Skip prompt" has the focus at first, so the keyboard shortcut S then Enter skips without a reason. Cancel (or Escape) skips nothing. Fixed 2026-12-08: Cancel used a bare `mat-dialog-close`, which closes with `''`, the same as "skip without a reason". Before 2026-12-08, S skipped straight away. The skipped prompt is replaced with a new one, so the batch stays full while prompts remain (step 4).
- **Submit recordings** saves the whole batch, shows a snackbar confirming it, and then shows a congratulations screen with "Record another batch" and "I'm done for now". There's also a message when no prompts are left (steps 9-10).
- Keyboard shortcuts: Space starts/stops recording, P plays or pauses the take (added 2026-12-08), Enter accepts the current recording (or submits once all are accepted), S opens the skip pop-up, and 1-5 go to that prompt. Shortcuts are ignored while typing or while a pop-up is open (2026-12-08; before, number keys pressed in the Microphone details dialog changed prompts behind it). Space/Enter on a focused button keep their normal behaviour. The list of shortcuts is hidden on touch screens.
- **A picture of each take** (added 2026-12-08, `shared/audio-view/`), once a prompt is
  recorded, to help spot noise: a waveform (clipped parts in red), a
  sentence with the length and loudest point plus a tip when it's clipped or very quiet,
  and a Waveform / Spectrogram switch (steady hum shows as horizontal lines, hiss as haze at
  the top). Since 2026-12-08 the spectrogram replaces the waveform rather than appearing
  under it (on the Review page too), so switching doesn't change the height.
  - **It's also the player** on the Record page (2026-12-08), replacing the browser's own
    audio controls, which looked out of place: a round play/pause button, the picture as
    the position bar (the played part tinted, with a line where playback is; click or drag
    to move, or the arrow keys, Home and End when it has focus, as an ARIA slider), and
    "0:01 / 0:02". It's the player when given a `src`; the Review page doesn't pass one
    and keeps its own player. Drawn on a canvas from the WAV itself (`decodeWav` in `core/audio/wav.ts`,
    FFT in `core/audio/audio-analysis.ts`), with no extra library; colours come from the
    theme's `--mat-sys-*` tokens. **Tried live (2026-12-08)** with real recordings.
- **Booth display** (added 2026-12-08, `features/record/booth/`), for sessions where one
  person runs the Record page and the speaker reads from a monitor in a recording booth.
  "Booth display" (next to Microphone details) opens a second window at `/record/booth`
  showing only the prompt, its secondary text, "Prompt 2 of 5", and whether recording is
  on: a red frame around the whole screen plus "Recording", or "Not recording". It
  doesn't show listening back or accepted takes (decided 2026-12-08), and the operator's
  page keeps its own full-size prompt. Between batches it says "Waiting for the next
  prompt…".
  - The windows talk over a `BroadcastChannel` (`booth-channel.ts`); `BoothBroadcaster`
    is provided by the Record page. Each Record tab has an operator id (kept in
    `sessionStorage`, so it survives a reload), and the booth URL carries it, so a booth
    window follows only the tab that opened it. A booth window that opens or reloads asks
    for the current state; leaving the Record page sets it back to waiting.
  - In Chrome and Edge (which almost all studios use), the window is moved to fill
    another screen once the operator allows "Window management" (`getScreenDetails()`).
    Without that permission, or in other browsers, the operator drags it over. A "Full
    screen" button finishes the job, since browsers only allow full screen after a click
    in that window. After that click, the operator clicks back into the Record page for
    the keyboard shortcuts.
  - Not behind sign-in: it loads no data of its own, only what the Record page in the
    same browser sends it. Routes with `data: { hideNav: true }` hide the app's
    navigation bar (`app.ts`).
  - The prompt is set as large as fits (2026-12-08, after the first version's fixed
    sizes looked small on a booth screen): `fitText()` tries sizes until the prompt and
    its secondary text (at 0.45 of the prompt's size) fill 85% of the space, again when
    the window changes size. So a prompt without secondary text grows into the space, and
    a bigger screen gets bigger text. Limits: at least 24 px, and at most 14% of the
    screen's height, so "Yes." isn't huge. At 1920 × 1080 that's about 137 px for a short
    prompt and 103 px for a 160-character one.
- **Leaving with unsubmitted recordings asks first** (added 2026-12-08): moving to another
  page opens a "Leave without submitting?" dialog (Stay / Leave; the `confirmLeaving`
  route guard and `leave-recordings-dialog`), and closing or reloading the tab shows
  the browser's own "Leave site?" prompt. Someone who has just signed out isn't asked.
- Split into `record-page` (container) + `prompt-filters`, `batch-progress`, `prompt-display`, `recording-controls` (presentational), the `skip-prompt-dialog` pop-up, and the booth display (`booth/`). Confirmations use Angular Material's snackbar rather than ngx-toastr, whose latest release (20.0.5) only supports Angular 21.

Not yet checked end to end against Supabase in a browser: the scratch pad has no users or prompts yet.

**Prompt Management** (`src/app/features/prompt-management/`, route `/prompts`) — for
coordinators. Three tabs: **All prompts**, **Datasets**, and **Upload prompts**. The open
tab is kept in the address (`?tab=datasets`, `?tab=upload`), so reloading keeps it.

_All prompts_ (`prompt-table/`, `dialogs/`, `PromptAdminService`):

- A paginated `mat-table` over the `prompt_overview` view (redesigned 2026-12-11). Four
  data columns: the prompt (with its secondary text, and "Edited from #N" opening the
  version history), recordings (and how many were marked invalid), skips (the count opens
  skips and suggestions; a badge counts suggested corrections), and status ("Active",
  "Retired" with its reason, or "Replaced by #N" opening the history). A **Details** row
  under each prompt, like the Review page's, holds the prompt number, language, dataset,
  category, external id, and the dates it was added and retired.
- Filters: status (Active / Retired / All) as a button toggle like the Review page; a
  text search; language, dataset and category, each shown only when there's more than
  one to choose from (more than none, for categories) or it's already set; and a
  "Skipped by a speaker" chip. **All** shows one row per prompt: earlier versions of
  edited prompts are left out (they're under **Retired**, and in the history).
- Selecting a dataset's prompt count on the Datasets tab opens this tab filtered to that
  dataset.
- **Edit** (`edit-prompt-dialog`): text, secondary text, language, dataset, category, and
  external id. If the prompt has been recorded or skipped, the dialog warns that saving
  new text will retire it and create a linked new version ("Save as new version").
  Existing recordings stay with the old version.
- **Retire / Make active**, in each row's menu (it was a slide toggle until 2026-12-11,
  which looked lighter than it was): retiring asks for a reason (`retire-dialog`). A
  prompt replaced by an edited version can't be made active, because two versions can't
  both be active.
- **Bulk retire / make active**: retire the selected prompts with one reason for all of
  them, or make them active again. Prompts already in that state, and replaced versions,
  are skipped, and the confirmation says how many.
- **Bulk edit** (`bulk-edit-dialog`): set the language, dataset, or category of the
  selected prompts.
- **Skips and suggestions** (`prompt-skips-dialog`): every skip reason and suggestion.
  "Use this suggestion" opens Edit with that text.
- **Version history** (`prompt-history-dialog`): every version of a prompt, oldest first.

_Datasets_ (`dataset-table/`, `dialogs/edit-dataset-dialog`):

- Lists each dataset with its source, the languages and categories its prompts use
  ("no category" isn't listed), active/total prompts (a button that shows the dataset's
  prompts on the first tab), recordings, and an **Active** toggle.
- **Retire / reactivate**, one at a time or for selected datasets. A retired dataset's
  prompts aren't offered to speakers (`next_prompts` skips them), but each prompt keeps
  its own status, so reactivating restores exactly what was there. Retired datasets are
  hidden from the Record page's filter and the upload form, and marked "(retired)" in
  the prompt table.
- **Edit**: name and source, plus one row per language and category the dataset uses:
  keep it, move those prompts to another existing one, remove the category, or create
  a new one just for this dataset. Other datasets aren't changed (decided 2026-10-29:
  renaming is per dataset, not global). Swaps (A→B and B→A) work.

_Upload prompts_ (`prompt-upload/`, PRD 5.2 Option A), in three numbered steps:
"1. Choose a file", "2. Describe the prompts" (fields in pairs, with hints below them
rather than overlapping the next field), and "3. Check and add" (the matches below and
the button).

- Choose a `.txt` file (one prompt per line), or a `.tsv` or `.psv` file (header row with
  a `text` column, and optional `secondary_text` and `external_id` columns, with no
  quoting). The page shows the format as a small example table, in English and French. CSV was dropped on 2026-10-29. `parse-prompt-file.ts` reads the file in the
  browser. It removes repeated prompts and reports problems that block the upload: rows
  with no text, a missing `text` column, repeated external ids, an empty file, or an
  unsupported file type.
- Preview of the prompt count and the first five prompts.
- **Prompts already in the dataset** (decided 2026-12-08), matched by `external_id`, which
  is unique among a dataset's active prompts. When an existing dataset is chosen, the
  preview asks Supabase (`match_uploaded_prompts`, in migration `20261208120000_prompt_upload_matching.sql`) and lists, with up to three examples
  each, the prompts with the same text ("already there", left as they are) and those
  with new text ("a2: old text will become new text"). Prompts with new text are
  updated only if the coordinator ticks "Update these prompts to the file's text"; an
  update works like an edit from the Prompts page (`edit_prompt`), so a recorded or
  skipped prompt gets a new version. Prompts without an external id are always added.
  The button says how many are added and updated, and is disabled when there's nothing
  to do.
- Choose the language, dataset, and (optional) category from the existing ones, or
  create new ones. A new dataset's name and source are suggested from the file name.
- **A new dataset or category only needs a name** (decided 2026-12-08): its id is made
  from the name by `idFromName()` in `reference-ids.ts` ("Farm Animals" →
  `farm-animals`, accents dropped, `-2` added if taken) and shown under the field. The
  id is fixed at creation, so renaming later doesn't change exports. A name with no
  Latin letters or digits (syllabics, for example) shows an id field instead. A name
  that matches an existing one (ignoring case) is refused, since it's most likely meant
  to be chosen from the list. A new language still needs its code typed in: it's a
  language tag (`crk`), which can't be made from the name. The Edit dataset dialog's
  "Move to a new category" works the same way.
- A Signal Forms form (`form()`, `[formField]`, `[formRoot]`) with required, id-pattern,
  and "already exists" validation shown through `mat-error`.
- `PromptImportService` creates any new language, category, or dataset, then saves the
  prompts with Supabase's `import_prompts`, in one transaction, so they're all saved or
  none are. The database matches external ids again itself, so the result is right even
  if the dataset changed since the preview. A snackbar says what was added, updated, and
  left alone.
- Without Supabase, the page explains that managing prompts needs it.

**Review** (`src/app/features/review/`, route `/review`, reviewers only) — PRD 5.3, 6.4:

- **Playback** (2026-12-02): a "Listen" column (`clip-player`) with a play/pause
  button, a seek bar and the time ("0:02 / 0:05"). The seek bar is a `mat-slider`, so
  reviewers can click or drag to any point, or use the arrow keys, Home and End; it
  works before the first play too (playback then starts there). It replaced the browser's own
  audio controls, which were too cramped in a table row. The bar follows the audio
  on every animation frame (the `timeupdate` event alone made it jump), except while
  it's being dragged. Material animations are off inside the player
  (`MATERIAL_ANIMATIONS`), because the bar's easing made it trail the audio. That also turns off the button's ripple and
  the tooltip's fade there. The first press asks the
  storage broker for a 5-minute signed link (`getRecordingUrl()`); an expired link is
  fetched again on the next press.
- **Missing audio is marked invalid automatically** (decided 2026-12-02). Clips
  recorded before the broker (in memory or the S3 test) have no audio in the bucket.
  The broker answers 404, the adaptor throws `RecordingNotFoundError`, and the page
  saves an invalid decision with the reason "The audio file is missing from storage."
  (attributed to the reviewer who pressed play), which sends the prompt back to the
  speaker.
- **Details and waveform** (PRD 6.4, added 2026-12-08 as "Waveform"; "Details" since
  2026-12-10): "Details" under each player opens a full-width row under that clip (one
  at a time) with the Record page's `AudioView` (waveform, loudness note and spectrogram
  toggle, `clip-waveform/`), then the prompt number, recorded and reviewed times,
  language, and dataset name. The audio is downloaded only
  when the row is opened, through the same short-lived link as playback.
- **Keyboard shortcuts** (added 2026-12-08), on the current clip, which is highlighted:
  J / K next / previous (clicking a row also chooses it), Space play or pause, V valid,
  I invalid, C correct text, D details (W until 2026-12-10). Listed behind a "Keyboard
  shortcuts" button since 2026-12-10 (a permanent line before). Ignored while typing or
  with a dialog open; Space on a focused button keeps its normal behaviour. After a
  decision takes a clip out of the list, the clip that moves into its place is current.
  `isTextEntry` / `isActivatable` moved to `shared/keyboard.ts`, shared with the Record page.
- A paginated table of clips from the `clip_overview` view, oldest first. Filters: status
  (not reviewed yet by default, valid, invalid, or all) as a button toggle set apart
  from the rest, then language, speaker, text search, and recorded date range
  (`mat-date-range-picker`).
- **Trimmed rows** (redesigned 2026-12-10): four columns (Listen, Prompt, Speaker,
  Decision) instead of six, so the table fits a laptop without scrolling sideways.
  Each row shows the text the speaker was shown, at a larger regular weight (plus the
  prompt's current text if it was edited since, and any correction), who recorded it,
  and the decision. The pressed Valid / Invalid button is the status (a pressed Invalid
  uses the error colours), with the reason and "Reviewed by" under it. The duration
  (already in the player), recorded time, language, dataset and prompt number moved to
  the details row. Display names only.
- **Valid** (one click), **Invalid** (optional reason, `invalid-reason-dialog`; since
  2026-12-10 the reasons come from the community config's `review.invalid_reasons`, as
  radio buttons, plus "Other" with a text box unless `review.allow_other_invalid_reason`
  is false, like the skip dialog; a clip already invalid opens with its reason, and a
  reason since removed from the config is offered as an extra choice when "Other" is
  off, so saving again doesn't drop it), and
  **Correct text** (`correct-text-dialog`; saves the clip as valid with what was actually
  said). Decisions can be changed. `ReviewService` saves them as an upsert on
  `review_decision`.
- Valid and Invalid sit together as a pair of outlined buttons with icons. The one matching
  the clip's current decision is filled and `aria-pressed`, so each row shows its decision
  where it's made. Correct text follows as a text button. The actions never wrap (narrow
  screens scroll the table), and status pills don't wrap either (2026-10-30).
- An invalid clip sends its prompt back to the speaker (`next_prompts`). A corrected clip
  counts as valid and done.

**Accounts without email** (decided 2026-10-29). Supabase never sends email, there's no
public sign-up, and coordinators never set passwords.

- **Invites:** on the Admin page, a coordinator invites someone with a display name,
  roles, and how long the link lasts (1-90 days, 7 by default). They get a one-time link
  (`/join?code=…`), shown once, to share however suits the person.
- **Joining** (`features/join/`): the person chooses a **username** and password. Their
  account is then **pending**: banned at the Supabase auth level, so they can't sign in
  until a coordinator selects **Approve**. This closes the forwarded-link risk.
- **Password resets** (`features/reset-password/`): a coordinator creates a one-time reset
  link (24 hours, `/reset?code=…`), and the person chooses a new password.
- **People section of the Admin page** (`features/admin/people-admin/`, coordinators only;
  operators see the rest of Admin):
  - **People tab:** display name, username, roles, and status (active / waiting for
    approval / disabled), with Approve, Edit name and roles, Create password reset link,
    and Disable / Enable account.
  - **Invites tab:** pending / used (by whom) / expired / cancelled, with Cancel invite.
  - New links appear once in `share-link-dialog` with a Copy button.
- **Sign-in:** the login page takes a username (or an email, for accounts made in the
  Supabase dashboard). The StorageAdaptor maps usernames to placeholder addresses
  (`<username>@users.speechrecorder.invalid`, `signInEmail()`), which never receive
  mail. Pending or disabled accounts get a clear "waiting for approval, or disabled"
  message (`account-not-active` error).
- **Edge Function** `supabase/functions/accounts`: creates accounts from invite codes,
  sets passwords from reset codes, and approves, disables, or re-enables accounts
  (coordinators only, checked from the caller's JWT). It runs with the service-role key,
  which never reaches the browser. Codes are 20 characters (about 100 bits), stored only
  as a SHA-256 hash that coordinators can't read, single use, expiring, and rate-limited
  to 10 failed attempts per IP address per 15 minutes. `PeopleService` calls it through
  `supabase.functions.invoke`.
- **Disabling signs the person out everywhere, straight away:**
  - The Edge Function ends their sessions (`end_sessions()`), so they can't be renewed.
  - The database stops honouring their still-valid access token: `has_role()` and their
    own clip and skip inserts require an active account (`is_active()`).
  - The app watches the signed-in person's own profile over Supabase Realtime
    (`SupabaseAuthenticationProvider`). When the status stops being `active`, it signs
    them out and reports `{ status: 'anonymous', reason: 'account-not-active' }`. The nav
    then sends them to the login page, which explains why. Restoring a session for an
    inactive account also signs it out.
- Tested end to end on the scratch pad with real calls: invite, redeem, refused while
  pending, approve, sign in by username, reset, old password refused, disable, refused,
  reused codes refused, and rate limiting. A second live run disabled a signed-in user
  through the real provider. Within seconds the app was told and the browser session
  was gone, the old token's `is_active()` was false and its writes were refused, and
  signing in again was refused. Both test accounts were deleted afterwards.

**Usage statistics** (PRD 6.6; built 2026-10-30, `features/stats/`, `UsageStatsService`,
`supabase/migrations/20261106120000_usage_stats.sql`, and
`20261211120000_usage_stats_retired_datasets.sql`). Decisions from 2026-10-30:

- **Definitions:**
  - A prompt counts (the `available` column, shown as "Prompts") if it isn't retired.
    Prompts in retired datasets count too (GitHub issue #29, 2026-12-11): retiring a
    dataset only stops it being offered, and its work is still the community's. The
    Datasets tab lists retired datasets as "Name (retired)". Retired prompts are still
    left out, since they're mostly earlier versions of edited prompts.
  - A prompt is _recorded_ once it has a clip that isn't marked invalid.
  - It's _reviewed and validated_ once it has a clip reviewed as valid. A prompt whose
    clips were all marked invalid counts as still to record.
  - So available ≥ recorded ≥ validated.
  - Recorded audio counts every clip. Validated audio counts valid clips only.
- **Admin page, Analytics** (`admin-analytics`):
  - Summary tiles for all languages: prompts, recorded and reviewed-and-validated
    prompts as a count with a percentage (e.g. "21 (7%)"), and validated audio ("Xh Ym").
  - Below them, a Material tab group shows one view at a time. Tab content is created
    when it's first opened.
    - **Fixed (2026-10-30):** switching tabs showed only part of the new tab for a moment.
      The group used `dynamicHeight`, which measured the new tab before its charts had
      rendered and clipped it to that height. It now has no `dynamicHeight` and no slide
      animation (`animationDuration="0ms"`, like the People and Prompts tab groups), so each
      tab is as tall as its content. The tab group is also at least a window tall, so
      switching to a shorter tab doesn't shrink the page and move the scroll position.
    - **Languages:** a horizontal bar per language, on one absolute scale.
    - **Datasets:** the same chart (`segmented-bar-chart`) normalized to 100% per dataset.
    - These two charts are split into Reviewed and validated / Recorded, not yet reviewed /
      Still to record, with a text key above each.
    - Both are sorted by name. (They had a sort menu, by name, least validated or largest
      review backlog, until 2026-12-11; removed at the user's request.)
    - **Speakers** (coordinators only): `ranked-bar-chart` of recorded audio, top 10 plus a
      muted "+ M others" bar. Tooltips show the share of all recorded audio.
    - **Reviewers** (coordinators only): the same chart, of reviews submitted. Clips aren't
      assigned to reviewers, so there's no "assigned" denominator. The shared backlog
      appears once, as "N clips waiting for review".
  - Every view has loading, error and empty states. A Chart / Table switch shows the same
    numbers as a `mat-table`; the people tables list everyone, not just the top 10.
  - One blue hue (the theme's primary at full, 50% and 14% strength); text uses the theme's
    text colours.
  - ECharts `aria` descriptions are generated from the data. Long names are truncated, with
    the full name in the tooltip and the table.
  - Option building is in pure, unit-tested functions (`analytics/*-options.ts`).
  - Removed from the first version: the 30-day community chart, the clips-today,
    active-speakers and skipped tiles, the skip and % invalid columns, and the
    `community_usage` / `community_daily_activity` SQL functions.
  - Operators see the tiles, languages and datasets. Coordinators also see speakers and
    reviewers, and the database returns nothing to anyone else.
- **My activity** (`/me`, from the account menu; any role): unchanged. Your own numbers only,
  with no comparisons (PRD 9 rules out leaderboards). The ranked speaker chart is for
  coordinators only.
  - Speakers see clips today, in the last 7 days and in total, time recorded, and a
    30-day chart. Review outcomes and skips are deliberately not shown to them.
  - Reviewers see their reviews today and in total, how many they marked valid or invalid,
    how many texts they corrected, and a 30-day chart. A review counts on the day of
    its latest decision (decided 2026-12-08).
- **How it works:**
  - Security-definer SQL functions (`language_progress`, `dataset_progress`,
    `review_backlog`, `speaker_stats`, `reviewer_stats`, `my_*`) check the caller's role.
    A shared `prompt_progress()` helper can't be called directly. Everything is aggregated
    on the server.
  - Charts use Apache ECharts through `ngx-echarts`, registering only the modules they use.
  - Without Supabase, the pages say statistics need a Supabase project.
- **Tests:**
  - PGlite checks:
    - role checks
    - available ≥ recorded ≥ validated
    - invalid-only prompts counted as still to record
    - retired prompts and datasets left out
    - a language with no prompts
    - `prompt_progress` not callable
    - the `my_*` day boundaries
  - Unit specs cover the mapping, the option builders (zero reviewed, zero recorded, zero
    available, a single speaker, fewer people than N, the fold), the tabs, operator vs.
    coordinator views, the table switch, and the error state.
  - **Applied to the scratch pad on 2026-10-30.** Checked as a coordinator inside a
    rolled-back transaction. Gitxsan: 312 available, 21 recorded, 21 validated, 0 clips
    waiting. Speakers total 22 clips, matching 22 reviews. Not yet looked at in a browser.

**Export** (`features/export/`, route `/export`, coordinators; built 2026-12-02,
PRD 5.4 Option A and 6.5). Decisions from 2026-12-02: formats are **EveryVoice and JSON**;
**valid clips** always, with checkboxes to add unreviewed and invalid ones; filters for
**languages, datasets, speakers and a recording date range** (none chosen means all); a
**zip download built in the browser**, with a **flat layout** option (`wavs/<clip id>.wav`
instead of `recordings/<prompt id>/<clip id>.wav`); **every export also logs its metadata
to storage, naming who made it**; **Chrome/Edge stream big zips to disk; Firefox/Safari
are capped at 1 GB**.

- One **Create export** button (until 2026-12-11 there were two, "Prepare zip" and "Save
  list to storage only", which differed only in whether a zip was planned; skipping
  **Save audio zip** does the same). It calls `exportDataset()` with a zip layout on the
  broker adaptor; the broker (coordinators only) writes `exports/<time>/` with:
  - `metadata.psv`: EveryVoice columns as in `StorageAdaptor/mock/exportExamples.ts`
    (`basename|raw_text|speaker|id|text|language|dataset|domain|source`). `basename` is
    relative to the audio folder without `.wav`: the root for the nested layout
    (`recordings/12/<clip id>`), `wavs/` for the flat one (`<clip id>`). `raw_text` is the
    text shown; `text` the corrected text if any; `domain` the category; `source` the
    dataset's source. `|` and line breaks inside values become spaces.
  - `clips.json` (every field, including the review), `people.json` (speaker, reviewer and
    exporter ids → display names), `export.json` (who made it, when, the filters, the zip
    layout if any), and a `README.txt`.
- With a zip, the reply also carries a **zip plan**: the same metadata laid out for the
  zip, a signed link (1 hour) to each clip's audio, and the estimated size (from duration
  and sample rate). `features/export/export-zip.ts` builds the zip with `client-zip`
  (stored, not compressed), downloading clips one at a time; if a link has expired it asks
  for a fresh one (`getRecordingUrl`). Clips without audio are listed in
  `missing-audio.txt`. Chrome/Edge write to a file chosen with `showSaveFilePicker`;
  other browsers build a Blob in memory and refuse zips over 1 GB.
- `ZipDownload` (`features/export/zip-download/`) shows the size and the barriers before
  saving: egress allowance, disk space, keeping the tab open, the browser limit, with a
  link to the "Exporting recordings" docs page (`docs/docs/using/exporting.md`). It shows
  progress ("Adding recording 41 of 230…").
  Saving is labelled "Save audio zip".
- Dates are days in the coordinator's time zone (`core/dates.ts`, shared with Review),
  sent as instants; the upper bound is the start of the day after the end date.
- Fixed 2026-12-02: the page said "Exporting needs a Supabase project" even with Supabase,
  because the device-copy wrapper (`DeviceCopyStorageAdaptor`) didn't pass
  `exportDataset()` on to the broker. It does now, and the page's availability depends
  only on Supabase being configured.
- After an export, one "Download metadata (zip)" button fetches the logged files (10-minute
  links) and zips them in the browser (`downloadFilesAsZip`); the page no longer lists
  each file or the storage folder (decided 2026-12-02). The audio zip panel is headed
  "Audio zip", with a "Save audio zip" button. An export with no matching clips writes
  nothing and says so.
- Selection is the SQL function `export_clips()` (service role only; date range added in
  `20261202140000_export_date_range.sql`), fetched in pages of 1,000. Applied to the
  scratch pad; the date filter checked in SQL. **Not yet tried in a browser.**
- ~~**QUESTION:** does EveryVoice accept basenames with folders in them?~~ **Resolved
  (2026-12-02):** yes, it handles nested layouts; the flat layout is an option anyway.
- ~~**QUESTION:** the app can't see how much egress allowance is left, so it only warns.
  Should it also count what it has exported this month?~~ **Resolved (2026-12-02):** the
  warning is enough for now.
- ~~**TODO:** list earlier exports on the page.~~ **Done (2026-12-08):** "Earlier exports"
  below the form (`export-history/`) lists the last 10 (decided 2026-12-08; it was 20), newest first: when, how many clips,
  who made it, and the choices (with names for languages, datasets and speakers). Each
  has "Download metadata (zip)" and "Use these choices", which fills in the form (old
  audio isn't downloaded again; exporting again gets the clips' current reviews). The
  broker's new `export_history` action lists `exports/` and returns 10-minute links to
  each export's files; the browser reads each `export.json` through its link, since the
  storage backends have no "read a file" operation. Deployed to the test project
  2026-12-08 and **tried live** (before the deploy the list showed an error, as the live
  broker didn't know the action). A failure to list now shows the broker's own message.
- ~~**TODO:** download the next clip while the current one is written into the zip (faster).~~
  **Done (2026-12-08):** up to 3 clips download at once, ahead of the one being written;
  they still go into the zip in order. Not timed against a real export.
- ~~**TODO:** zip downloads for S3/WebDAV/Google Drive need the broker's read path for those
  backends (presigned links for S3; pass-through for WebDAV and Drive).~~ **Done:** every
  backend has `readLinks` (presigned for S3, transfer links for WebDAV and Drive). Tried
  live on S3 (2026-12-08); not yet on WebDAV or Drive.

**Sample rates in exports** (2026-12-09). `writeExport` counts the clips at each sample
rate (`countBySampleRate`) and returns them as `sampleRates`; `export.json` has
`sample_rates` and the README lists them. The Export page points out mixed rates after
an export. The Record page tells a speaker when their microphone is below the
community's rate. **Not deployed yet:** the broker needs `supabase functions deploy
storage`; the page copes with an older broker (the field is optional).

**Daily snapshot** (2026-12-02, `20261202130100_daily_snapshot.sql`). A Supabase Cron
job (`daily-storage-snapshot`, 09:00 UTC) calls the broker's `snapshot` action through
`pg_net`, authenticated by the `x-snapshot-secret` header (function secret
`SNAPSHOT_SECRET`; Vault secrets `project_url` and `snapshot_secret`). It writes
`metadata/snapshot-<date>/` (`clips.json` with every clip and its review,
`people.json`, `prompts.json`, `datasets.json`, `languages.json`, `categories.json`),
deletes snapshots older than 30 days, and rewrites the storage-root `README.txt`.
Applied to the scratch pad and run by hand and through `pg_net`: 64 clips, all files
written; a wrong secret is refused. The Storage options docs page covers the secrets, and (2026-12-09)
how to check the last run. **2026-12-09:** the job now waits up to 5 minutes for the
broker (`20261209120000_snapshot_timeout.sql`); pg_net's default 5 s cut off the S3 run.

**"Needs Supabase" notice** (`shared/needs-supabase/`, 2026-12-02): the Review, Export,
Prompt management, People and Activity pages show one shared message when the community
has no Supabase project, linking to the setup guide on the docs site.

**Placeholder routes** — none left. `AdminPage` shows the community name, the
coordinators' people section, and the usage dashboard.

**Routing and RBAC** — `/login`, `/record`, `/prompts`, `/review`, `/export`, and
`/admin` are lazy-loaded via `loadComponent`; `''` redirects to `/login`. Protected
routes refresh the provider session/profile before every navigation. Anonymous users
return to `/login` with a safe return URL; authenticated but unauthorized users see
`/access-denied`. Sign-in (or a restored session visiting `/login`) opens the first
permitted feature: speaker → Record; coordinator → Prompts; reviewer → Review;
operator → Admin. A safe requested return URL is still honoured, and an authenticated
user with no application role sees `/access-denied`. Current policy: speaker → Record;
coordinator → Prompts and Export; reviewer → Review; coordinator or operator → Admin
(simplified on 2026-10-29: Prompts no longer includes operators, and Review no longer
includes coordinators). Only coordinators see Prompts in the header.

**App shell / navigation** (`src/app/layout/nav.ts`) — a header showing the active
community's name and only the links the current profile allows. Authenticated users get
an account menu (display name, username, Logout); anonymous users see Login only.
Hiding links is UX only; data APIs must enforce equivalent authorization and RLS.

**Storage status indicator** (`src/app/layout/storage-status.ts`) — a toolbar icon for
signed-in users, shown next to the account menu, that reports the storage backend's
`healthCheck()` result (ADR-001). It shows `cloud_done` when ok, `cloud_off` when not ok
or when the check throws, and a spinner while checking. The tooltip/accessible name
carries the adaptor's message (e.g. "authentication failed"). It checks on load, on click,
when the browser comes back online, and after each submitted batch; there is no polling.
While the browser is offline it shows `cloud_off` ("offline"). When a batch fails to save
(`ClipService.lastSaveError`), it shows `cloud_off` with the reason until the next batch
saves or the speaker clicks to re-check. It is loaded with `@defer (on idle)` to keep it out
of the initial bundle.

**Authentication foundation** (`StorageAdaptor/src/auth/`) — provider-neutral public
types, an `AuthenticationProvider` interface, typed authentication errors,
`NoOpAuthenticationProvider`, and `SupabaseAuthenticationProvider`.

- The **no-op provider** (for development, `authentication.type: none`) always
  returns a fixed local "Test User" session with all four application roles, for both
  session restore and password sign-in.
- The **Supabase provider** receives a caller-created Supabase client, adapts session
  restore/sign-in/sign-out/auth-state subscriptions, reads identity and roles from
  `profiles`, and uses the immutable `auth.users.id` as the clip speaker ID.

**Supabase schema** (`supabase/migrations/`) — tables are named in the singular.
The repo now defines the full schema:

- `profile`: role validation, RLS, an own-row select policy, and an insert trigger
  that creates a default speaker profile for each new `auth.users` row. The trigger
  was broken (it inserted into `profiles`) and is fixed in `20261028120000_…`.
- `20261028120100_create_prompt_and_clip_tables.sql` adds:
  - reference data: `language`, `category` (domain and category combined), `dataset`
  - `prompt`: the text speakers read, with int4 ids, an operator-supplied `external_id` that
    is unique within a dataset, and retirement fields (`retired_at`, `retired_by`,
    `retired_reason`). The three must be set together.
  - `clip_record`: renamed from `recording`. Its `id` is the storage adaptor's clip
    UUID, and `storage_path` holds the audio's location relative to the community's
    storage root (e.g. `recordings/{prompt_id}/{clip_id}.wav`), not a URL.
  - `review_decision`: one decision per clip (valid/invalid, optional reason,
    reviewer, time); changing a decision updates the row.
  - `prompt_skip_record`: one row per speaker × skipped prompt, with skip reasons (array) and
    a suggested correction. It replaces the draft's `speaker_prompt` progress table.
  - `next_prompts(language, dataset, category, limit = 5, randomize = true)`: returns
    the signed-in speaker's next batch. A prompt is available unless it's retired,
    the speaker skipped it, or the speaker has a clip for it that isn't marked
    invalid. A clip rejected in review therefore puts its prompt back in the pool
    automatically, with `previously_recorded = true` so the UI can say re-recording is
    expected.
  - `has_role(role)`: used by RLS policies; reads only the caller's own profile.
  - an index on `clip_record (speaker_id, prompt_id)`, which `next_prompts` checks for
    every candidate prompt.
- `20261029120000_allow_prompt_management.sql` adds `can_manage_prompts()` (coordinator
  or operator), lets those roles insert into `language`, `category`, `dataset`, and
  `prompt`, and defaults `dataset.created_by` to the uploader. A dataset can't be
  created in someone else's name. Tested in PGlite: coordinators and operators can add
  prompts, speakers and reviewers can't, and nobody can update prompts yet. Applied to
  the scratch pad on 2026-10-29 with `supabase db push`.
- `20261030120000_prompt_editing.sql`:
  - Limits `can_manage_prompts()` to coordinators, and review decisions to reviewers,
    matching the route roles.
  - Adds `prompt.created_at` and `prompt.replaces_prompt_id`, with at most one successor
    per prompt. External ids are now unique only among active prompts, so a new version
    keeps its id.
  - Adds an index on `clip_record (prompt_id)`.
  - Adds the `prompt_overview` view, with usage counts and `replaced_by_id`.
  - `edit_prompt()` versions a prompt when its text changes after it was recorded or
    skipped, and edits in place otherwise.
  - `set_prompt_retired()` (since replaced by `set_prompts_retired()`, below) needs a reason to retire, and refuses to make a replaced
    prompt active again.
  - `prompt_history()` returns every version of a prompt.
  - Coordinators can read every skip, and can directly update only metadata columns.
    Text and retirement change only through the two functions, so versioning can't be
    skipped. Those functions run as `security definer` and check the coordinator role
    themselves; the Supabase advisor flags them as WARN, which is expected.
  - Tested in PGlite, and on the scratch pad as a coordinator inside a rolled-back
    transaction. Applied to the scratch pad on 2026-10-29 over HTTPS (`supabase db query
--linked`, recording the version in `supabase_migrations.schema_migrations`), because
    the VPN blocked `db push`.
- `20261031120000_dataset_management.sql`:
  - Adds `dataset.retired_at`, `retired_by`, and `retired_reason`, which must be set
    together.
  - Replaces `next_prompts` to skip prompts in retired datasets.
  - Adds the `dataset_overview` view (prompt, active prompt, and recording counts, plus
    the languages and categories used).
  - Adds `set_datasets_retired(ids, retired, reason)`, which needs a reason to retire.
  - Adds `update_dataset(id, name, source, language_map, category_map)`, which renames a
    dataset and remaps its prompts in one statement.
  - Coordinators can update dataset name, source, and retirement (not in someone else's
    name). Both functions check for the coordinator role.
  - Tested in PGlite, and on the scratch pad as a coordinator inside a rolled-back
    transaction. Applied to the scratch pad on 2026-10-29 over HTTPS, the same way as
    the previous migration.
- `20261101120000_batch_prompt_retirement.sql` replaces `set_prompt_retired()` with
  `set_prompts_retired(ids, retired, reason)`, which retires or reactivates several
  prompts with one reason and returns how many changed. It skips prompts already in that
  state, and never reactivates a replaced version. The single-prompt toggle passes one
  id. It's `security definer` with a coordinator check, like `edit_prompt()`. Tested in
  PGlite and on the scratch pad (rolled back), and applied over HTTPS on 2026-10-29.
- `20261102120000_review.sql`:
  - Adds `review_decision.corrected_text`, which is only allowed when the status is
    `valid`.
  - Adds the `clip_overview` view: each clip with its prompt, review, and `export_text =
coalesce(corrected_text, text_recorded)`, and no speaker columns.
  - Tested in PGlite, and on the scratch pad as a reviewer (rolled back). Applied with
    `supabase db push` on 2026-10-29.
- `20261105120000_sign_out_disabled_accounts.sql`:
  - Adds `is_active()`. `has_role()` now requires an active account, and so do speakers'
    own clip and skip inserts.
  - Adds `end_sessions(user_id)`, which only the service role may run. It deletes the
    user's auth sessions and refresh tokens, and the Edge Function calls it when
    disabling.
  - Adds `profile` to the `supabase_realtime` publication. RLS still applies, so people
    only get their own row.
  - Applied with `supabase db push` on 2026-10-29, and the function was redeployed.
- `20261104120000_accounts.sql`:
  - Adds `profile.status` (pending / active / disabled).
  - Adds `invite`, `password_reset`, and `code_attempt` (for rate limiting).
  - Adds `create_invite()` and `create_password_reset()`, which return a new code once
    and store only its hash.
  - Adds `can_manage_people()` (coordinators).
  - Coordinators can read all profiles and edit display names and roles. Status only
    changes through the Edge Function.
  - Adds the `keep_a_coordinator` trigger: no removing your own coordinator role, and
    there must always be an active coordinator.
  - `has_role()` is now `security definer`, so policies on `profile` don't recurse.
  - `create_profile_for_new_user()` uses the username and display name from user
    metadata.
  - Grants the service role what the Edge Function uses: this project doesn't expose new
    tables to any role automatically, which first showed up as every code being
    "invalid".
  - Tested in PGlite 0.5.8 (with pgcrypto) and end to end on the scratch pad. Applied
    with `supabase db push` on 2026-10-29, and the function was deployed with `supabase
functions deploy accounts --use-api`.
- `20261103120000_review_people.sql`:
  - Adds `display_name_of(id)` and `clip_speakers()`. These are `security definer`
    functions that return display names only (never usernames, which are email
    addresses), and only to reviewers and coordinators.
  - Adds `speaker_id`, `speaker_name`, and `reviewer_name` to `clip_overview`.
  - Tested in PGlite (speakers get no names) and on the scratch pad (rolled back).
    Applied with `supabase db push` on 2026-10-29. The advisor flags both functions as
    WARN, which is expected.
- RLS is enabled on every table. Authenticated users can read reference data and
  prompts. Speakers can read and add only their own clips and skips, and can read
  decisions on their own clips. Reviewers and coordinators (the Review route's roles)
  can read all clips and add or change decisions.

These migrations were applied in order and exercised in PGlite (a WebAssembly
Postgres) with a stubbed `auth` schema. The stub test checked:

- the trigger now creates profiles
- `external_id` must be unique within a dataset
- a speaker can record the same prompt twice
- a speaker can't write rows as someone else, write prompts, or read another speaker's
  rows

On 2026-10-28 the hosted project (`SpeechRecorderScratchPad`) was wiped and rebuilt
from these migrations with `supabase db reset --linked`, so it now matches the repo
exactly. Checks on the hosted project: RLS is enabled on all seven tables, the migration
history lists all four versions, a test `auth.users` insert (rolled back) produced a
speaker profile, and `supabase db advisors` reports no issues. The RLS policies have
only been exercised as a signed-in user in PGlite, not yet through the real Data API.
The app still reads only `profile`.

**Supabase client boundary** (`src/app/core/supabase/`) — `SUPABASE_CLIENT` is lazily
created once per injector from the runtime authentication config; requesting it in a
non-Supabase deployment produces a clear error.

**Angular authentication provider composition** (`src/app/core/auth/`) —
`AUTHENTICATION_PROVIDER` supplies the Supabase or no-op provider based on config.
Auth0 and Google configuration branches deliberately throw as unimplemented.

**Login page** (`src/app/features/login/`) — Material username/password form backed by
`AUTHENTICATION_PROVIDER`. `AuthenticationStateService` restores the session,
subscribes to auth changes, and exposes state to Angular.

**Authenticated recording attribution** (`record-page.ts`) — recorded and skipped clips
use the signed-in user's UUID.

**Tests** — one spec per model-backed service/component, mostly "creates successfully" plus some behavior assertions, and focused coverage for auth provider composition, the Supabase client token, and `defaultRouteForRoles()`. Intentionally not exhaustive, per `CLAUDE.md`.

**Documentation site** (`docs/`) — a Docusaurus 3.10.2 (TypeScript) site, with the
docs served at the site root. `npm run build` and `npm run typecheck` pass. The README
links to it. Pages (reorganised 2026-12-10):

- **Introduction**: links to each guide, including each storage option, and how the
  parts fit together (it wrongly said `community-config.yaml` chose the storage
  backend, and listed only S3, local and memory storage).
- **Setting up Supabase**: create a project, apply the schema, deploy the accounts
  function, turn off self sign-up, create the first coordinator, connect the app. Its
  "Before you start" lists only a Supabase account, the CLI (Homebrew on macOS) and the
  repository; the manual CLI download and VPN notes were specific to one machine
  (removed 2026-12-10).
- **Storage options** (`storage.md`, moved out of the setup guide): a comparison
  table, then Supabase Storage, S3-compatible storage, WebDAV and Google Drive, how
  recordings are saved, and the daily snapshot.
- **Using SpeechRecorder** (`docs/docs/using/`): an overview with a "Roles" section (one
  heading per role, so other pages link to `/using#coordinator` and so on; each page bolds
  and links its first mention of a role), then
  Recording, Reviewing, Managing prompts (moved from the setup guide), Exporting
  recordings (still at `/exporting`, which the app links to; now with earlier exports
  and sample rates), and People and activity (the Admin page, analytics and My
  activity). The setup guide's old note that the Review page can't play audio is gone.

- ~~**TODO:** set `url` in `docs/docusaurus.config.ts` once the docs are hosted.~~ **Resolved (2026-12-02):** the planned address is `https://speech-recorder.everyvoice.ca` (pages are at the root, e.g. `/supabase-setup`). The app links there through `SpeechRecorderUI/src/app/core/docs.ts`.
- ~~**TODO:** host the docs site at `https://speech-recorder.everyvoice.ca`; until then the app's docs links don't resolve.~~ **Decided (2026-12-09):** GitHub Pages, once the repository is public (see §2).

**Data model notes** (`layout.md`, untracked at repo root) — design notes and
justifications for the tables now in the live database.

---

## 2. What was deliberately left basic

- **The setup script's setting-up steps are untested on a fresh project**; its report
  (`--check`) has been run against the hosted one. It only sets up Supabase Storage
  itself; S3, WebDAV and Drive secrets are still set by hand, then checked.
- **No OAuth sign-in and no profile self-management.** Optional Google sign-in with an
  email allowlist is a possible add-on, for operators who want verified emails. There
  are no QR codes for invites yet.
- **There's no self-service password reset** (there's no email to send one to). People
  ask their coordinator for a reset link.
- **Auth0 and Google are not supported by Angular provider composition.** The no-op
  provider grants every role; what a production deployment with auth disabled should do
  still needs a human decision.
- **The storage broker supports Supabase Storage, S3, WebDAV and Google Drive.** Each has
  been tried live (S3 and Drive by us, WebDAV by Delasie). Exports' zips have only been
  tried live on S3 and Supabase Storage.
- **The booth display hasn't been tried on a real two-monitor setup yet.** Moving the
  window to the second screen and the "Window management" permission prompt were only
  checked in code; the browser tests cover the syncing between the two windows.
- **Without Supabase, prompts are mock data with no history**, so recorded and skipped
  prompts come back in later batches.
- **Skips have no "suggested correction" field yet**, although `prompt_skip_record.suggestion` exists.
- **Export zips are built in the browser**, downloading up to 3 clips ahead; Firefox and
  Safari are limited to 1 GB. Only the last 10 exports are listed, and there's no count
  of egress used.
- **Usage statistics are basic.** They have no date-range picker or export, and refresh
  when the page is opened, not live.
- **Export rule:** only valid clips by default (PRD 6.5), using the corrected text where
  there is one; unreviewed and invalid clips can be added.
- Uploaded prompts are only matched with existing ones by `external_id` (2026-12-08):
  a file without external ids can add the same text twice. There's no way to delete a
  prompt (prompts are retired instead).
- **Only clip-length quality checks.** Recordings shorter than `min_clip_duration_ms` are rejected, and the Record page stops a recording automatically at `max_clip_duration_ms` (decided 2026-12-08: optional, 15 s by default, at most 30 s; the storage broker also refuses clips that report more than 31 s). Clipping and very quiet recordings are pointed out under each take (2026-12-08, see the Record feature), but not blocked; there's no silence detection (PRD 6.1). Recording settings aren't shown to speakers (decided 2026-10-29).
- **Page layout is still set per page.** Each page sets its own `max-width` and
  padding (48rem for Record, 72rem for the data pages, 40rem for messages), and some
  stylesheets style bare `h2`s. There's no shared page-layout class yet.
- **No i18n implementation** (explicitly out of scope for v1 per PRD).
- **No GitHub-triggered prompt upload** (PRD 5.2 Option B was not chosen).
- **The docs site isn't live yet.** `.github/workflows/docs.yml` publishes it to GitHub
  Pages (2026-12-09), but Pages has to be switched on for the repository and
  everyvoice.ca needs the CNAME record before `https://speech-recorder.everyvoice.ca`
  (linked from `core/docs.ts`) works.
- **The docs site says it's under construction**: an announcement bar on every page
  that can't be closed (`docs/docusaurus.config.ts`, 2026-12-09). **TODO:** remove it
  once SpeechRecorder is ready for communities to use.

---

## 3. Recently resolved

- **The first account gets every role** (2026-12-11): `setup-site.sh` (and the manual steps) now give the first account `speaker`, `reviewer`, `coordinator` and `operator`, so whoever sets up a site can use every page. Accounts that already exist are not changed.
- **48 kHz by default** (2026-12-11): the example config and the starter template now use `sampling_rate: 48000` (was 44100), and the docs size estimates are for 48 kHz (about 5.8 MB per minute). 44100 is still an allowed value; tests that use it as a microphone rate are unchanged.
- **Setup docs lead with the easiest path** (2026-12-11): "Setting up a site"
  (`docs/docs/supabase-setup.md`, URL unchanged) now walks through copying the starter,
  turning on Pages, creating the Supabase project, installing the tools, running
  `./setup.sh`, naming the site, pushing, and finding the address; it answers public vs
  private repositories (public is safe: it only holds what the site shows anyway; private
  needs a paid plan and the site is still public). The step-by-step manual setup moved to
  a new "Setting up by hand" page; "Hosting the app" became "Other hosting" (container and
  other static hosts). The starter's publish workflow no longer fails before setup: it
  lists what's left (Pages off, config not filled in) in the run summary and publishes
  nothing, and once published it puts the address in the summary. GitHub can't set the
  repository's About website from a workflow token, so the docs say to tick "Use your
  GitHub Pages website". The starter's `./setup.sh --check` also checks the published
  site at the github.io address (following the redirect to a custom domain).
- **A setup script that checks its own work** (2026-12-11): `scripts/setup-site.sh`
  (also in each release, and run by the starter's `setup.sh`) links a Supabase project,
  pushes migrations, deploys both functions, sets up Supabase Storage (other backends'
  secrets are set by hand and checked), makes the snapshot secret and saves it for the
  broker and in Vault, turns off self sign-up (with `SUPABASE_ACCESS_TOKEN`, otherwise it
  asks), creates the first coordinator through the Auth admin API, and fills in the
  config's url and publishable key. Each step is skipped when already done. It ends with
  a report that reads back the real state: migrations applied, functions active, the
  storage backend (worked out from the SHA-256 digest `supabase secrets list` shows, so
  no secret is read) and its required secrets, the broker's and Vault's snapshot secrets
  match (compared as digests inside the database), the cron job and its last run,
  `disable_signup` from `/auth/v1/settings`, a coordinator exists, the broker refuses an
  unsigned request, the broker reaches storage (signed in as a coordinator, if given),
  the config is valid and points at this project, and the published site serves it.
  `--check` prints only the report. Checked with `--check` against the hosted project,
  from the repo and from an unpacked release; **the setting-up steps haven't been run
  against a new project yet.** The first `--check` found that the hosted project still
  allows self sign-up.
  Its first real run (2026-12-11) failed: the Supabase CLI answers `db query` in a
  different format when it detects an AI agent (`{"rows": [...]}`) than in a person's
  terminal (a plain list), so every database read failed outside the agent; and the
  secret key is masked without `--reveal`, so creating a coordinator got a 401. Fixed by
  always passing `--agent no` and `--reveal`, stopping when the database can't be read
  instead of carrying on with empty answers, and making an existing account a
  coordinator rather than trying to create it again.
  A user's run (2026-12-15) failed at "Couldn't read the project's database" with
  Supabase CLI **v3** (what `curl …/supabase/cli/main/install | bash` installs): v3 asks
  before running SQL, setting secrets or deploying functions on a hosted project, and
  refuses when it can't ask (with `-o json`, or output redirected). Fixed by passing
  `--yes` to those calls (v2 accepts it too), and `require_database` now prints the
  CLI's own error instead of hiding it. Checked v3.6.0 and v2.122.0 give the same JSON
  for `db query`, `secrets list`, `functions list` and `projects api-keys`; the full
  setup hasn't been rerun on v3. v3 also warns that `--linked`/`--project-ref` will be
  removed in v4 (in favour of `--remote=<ref>`). The script now checks the CLI's
  version first and stops, saying what to install, unless it is v3 or v2.122.0+ (the
  oldest tested); the setup docs say so too. Shipped by re-making the v0.1.0 release.
  // TODO: move to `--remote=<ref>` before Supabase CLI v4, then allow v4. The
  // starter's `setup.sh` also prints its "Next: commit and push" hint when setup failed.
- **Simpler site settings** (2026-12-11):
  - `community.language_code` is gone from the config: languages live in the database.
    The Record page starts with the first language that has prompts, and the Admin
    page's subtitle is just the community's name. Older files that still have the key
    load as before (unknown keys are ignored; tested in `config.test.ts`).
  - `community.contact_email` is now used: the sign-in page says "Questions? Contact
    <email>", as a `mailto:` link.
  - The example config's commented `review:` section had its reasons at the wrong
    indent, so uncommenting it made an invalid file; fixed.
  - `.env` is optional: `compose.yaml` mounts `./config` (git-ignored) unless
    `COMMUNITY_CONFIG` says otherwise, and every setting in `.env.example` is
    commented out with its default.
- **Releases, for hosting on GitHub Pages** (2026-12-11): pushing a `v*` tag runs
  `.github/workflows/release.yml`, which builds the app and attaches
  `speech-recorder-<version>.zip` (made by `scripts/package-release.sh`): the built app in
  `site/` with a `404.html` copy of `index.html` (so links like `/review` open on GitHub
  Pages), `supabase/` (config, migrations, functions), and the `StorageAdaptor/src` files
  the storage function imports. Communities publish it from a copy of the
  `EveryVoiceTTS/speech-recorder-starter` template, which adds their config. To work under
  a path (`<owner>.github.io/<repo>/`), the app now reads `config/community-config.yaml`
  relative to its `<base href>`, and builds invite, reset and booth links the same way;
  the starter's workflow sets the base. Checked by serving a release under
  `/speech-recorder/` with Pages' 404 behaviour. Each release also has
  `tools/check-config.cjs` (`scripts/check-config.ts`, bundled with esbuild), which the
  starter runs before publishing. v0.1.0 was the first release (2026-12-11). The docs
  have a new "Hosting the app" page: GitHub Pages through the starter first, then the
  container behind Caddy for HTTPS, then any static host.
- **Retired datasets stay in the usage statistics** (GitHub issue #29, 2026-12-11):
  `prompt_progress` no longer drops prompts in retired datasets, and `dataset_progress`
  lists retired datasets with a `retired` flag; the Admin page marks them "(retired)",
  and "Available prompts" is now just "Prompts". New pgTAP tests in
  `supabase/tests/database/usage_stats.test.sql`.
- **A clearer Prompts page** (2026-12-11): the prompt table went from ten columns to
  four, with language, dataset, category and ids in a Details row; status is a button
  toggle and retiring is in the row's menu; counts and "Replaced by" open their dialogs;
  filters appear only when there's a choice; **All** shows one row per prompt; datasets
  link to their prompts; tabs are renamed and kept in the address; and the Upload tab has
  an example table, paired fields (fixing a hint that overlapped the Category label) and
  a "3. Check and add" step. See Prompt Management in §1.
- **One button on the Export page** (2026-12-11): **Create export** always plans the
  audio zip, which only signs links; coordinators who don't want the audio just don't
  select **Save audio zip**. See Export in §1.
- **No sort menu on the Admin page's progress tabs** (2026-12-11): Languages and Datasets
  are always sorted by name; `sortProgress` became `sortByName`, and the section's
  `analyticsControls` slot, used only by the sort menus, is gone.
- **An icon instead of the framework defaults** (2026-12-10): Material Icons'
  `graphic_eq` in white on the primary seed colour (#2E6B5E), in
  `SpeechRecorderUI/public/favicon.svg`, with `favicon.ico` and `apple-touch-icon.png`
  made from it. It replaces Angular's favicon in the app and Docusaurus's dinosaur in the
  docs, sits in the docs navbar, and shows in the app's toolbar before the community's name.
  Public-facing text calls the product the **EveryVoice SpeechRecorder** (docs title,
  navbar, headings and banner; the app's tab title); code and paths keep `SpeechRecorder`.
- **Record page layout decisions** (2026-12-08): long prompts get a smaller text size
  rather than a taller card (prompts stay short, as a recording is at most 30 s); skip
  reasons are asked in a pop-up; progress and Submit sit in a bar stuck to the bottom of
  the window; and there's a P shortcut to play the take, plus an elapsed-time counter
  while recording. Then a **booth display** (2026-12-08): a second window with only the
  prompt, its secondary text, the recording state and the place in the batch, for a
  monitor in the recording booth; not listen-back or accepted states. Studios almost all
  use Chrome, so it's placed on the second screen automatically there. See the Record
  feature in §1.
- **Storage decisions** (2026-12-02):
  - **Audio goes through a "storage broker" Edge Function** (§5 question 1). Real storage
    credentials live only as Edge Function secrets. The function checks the caller's
    Supabase session and role, then hands out a signed upload/download link (Supabase
    Storage, S3) or passes the bytes through (WebDAV, Google Drive, using the
    coordinator's server-held token). The browser gets one small adaptor that talks to
    the broker. ADR-001 has an amendment saying so. The first version (Supabase Storage
    only) is built; see §1.
  - **Archival metadata lives in storage, not only in Supabase**, so audio is never
    stored without metadata and the folder stays usable if the site goes away before
    anyone exports:
    - **One write-once JSON file per clip**, `recordings/{prompt_id}/{clip_id}.json`,
      next to the `.wav`. It holds the facts fixed at recording time (clip, prompt and
      speaker ids, the text shown, language, dataset, category, recorded time, sample
      rate, duration, schema version). The broker writes it _before_ issuing the upload
      link, so audio can't exist without it. It replaces the per-speaker
      `metadata/clips-{speaker_id}.json` file, along with its read-modify-write and the
      WebDAV locking.
    - **Speakers appear only as UUIDs** in the per-clip files.
    - **A daily snapshot** (`metadata/snapshot-YYYY-MM-DD.*`, written by a scheduled
      job through the broker) holds what changes later: review status, reasons,
      corrected text, prompt and dataset state, **and the speaker UUID → display name
      mapping**. It shares code with the in-app Export.
    - A `README.txt` at the storage root describes the layout and fields.
    - **No metadata embedded in the WAV files** for now.
  - **Only speakers record**, as the Record route already allows. This resolves §5
    question 2.
  - **Export happens in the app** (PRD 5.4 Option A), which resolves §5 question 3 and
    implementation-plan open question 6.
  - **Google Drive is back in scope** for testing, reversing the 2026-10-28 parking
    below. **Only the coordinator connects Google Drive, once** (as ADR-001 says);
    speakers never sign in to Google. So the per-user implicit-grant sign-in in
    `google-drive-storage-adaptor.ts` will be replaced by a coordinator-held token kept
    on the server. (Done 2026-12-02; the browser adaptor was removed 2026-12-08.)
  - **Live storage testing starts with Supabase Storage's S3-compatible endpoint**
    through the existing S3 adaptor. Note: both community configs still use
    `backend: memory`, so audio from the Supabase testing so far wasn't kept anywhere.
- **Accounts without email** (decided 2026-10-29): invite links with coordinator
  approval, usernames instead of emails, and coordinator-issued reset links, all through
  the `accounts` Edge Function. This resolves the provisioning question. See §1.
- **Users are created by a coordinator** (decided 2026-10-28). No self-registration.
  This resolves the provisioning half of open question 3. Remaining work: the secure
  server-side provisioning path and RLS enforcement.
- **MVP is Supabase + S3** (decided 2026-10-28): Supabase Auth and Postgres as the
  application DB, the S3 adaptor for audio. This settles the direction for open
  question 1 (app DB: Supabase Postgres, not SQLite or flat files) and open question 4
  (prompts live in Supabase, not behind the storage adaptor). The tables already
  now exist as repo migrations (§1).
- **Schema review changes agreed with the DB developer** (2026-10-28), now in
  `20261028120100_…`:
  - Tables are singular. `recording` is renamed `clip_record`, matching `ClipRecord`.
  - `clip_record.id` is the storage adaptor's clip id. It's a UUID rather than int4
    because the browser already generates `clipId` with `crypto.randomUUID()`
    (`record-page.ts`), so the file and the row can share it without a round trip.
  - `storage_path` (a path relative to the storage root, not a URL) records where the
    audio was written, so storage can move without rewriting rows.
  - `prompt.id` is int4, and `sample_rate` is int4.
  - `prompt.external_id` is new, for operator-supplied ids from external systems.
  - `dataset.source` is kept, and "category" combines domain and category.
  - `skip_reason` stays an array, and `prompt_skip_record.suggestion` holds a speaker's
    correction (e.g. a typo fix) when skipping.
  - The same prompt can be recorded more than once, so `clip_record` has no unique
    (speaker, prompt).
  - Smaller fixes: `recorded_at` is now `timestamptz`, and the speaker id columns
    default to `auth.uid()`.
- **Progress is derived, not stored; review added** (2026-10-28, decided after the DB
  handover). `speaker_prompt` is replaced by `prompt_skip_record`, plus a `review_decision`
  table (one decision per clip) and a `next_prompts` function that works out what a
  speaker should see from their clips, review decisions, and skips. This resolves the
  two questions about `speaker_prompt`: nothing is written when a prompt is merely
  shown, and an invalid review returns the prompt to the speaker's pool with no extra
  bookkeeping. Prompts can be retired (`retired_at`, `retired_by`, `retired_reason`)
  rather than deleted. Tested against the hosted project in a rolled-back transaction
  as real signed-in users (speaker, second speaker, reviewer), covering serving,
  skipping, review, re-serving after an invalid review, role checks, and isolation
  between speakers. `supabase db advisors` reports no issues.
- **The DB developer handed the schema over** (2026-10-28); schema decisions now sit
  with the project lead. The `''` default on `category.id` and the leftover
  `sentence_*` constraint names are gone.
- **Profile-creation trigger fixed** (`20261028120000_…`): it inserted into
  `public.profiles`, which doesn't exist, so every new user insert failed (reproduced
  in PGlite). The same migration revokes public/anon/authenticated `EXECUTE` on the
  function, which the Supabase security advisor flagged as callable via
  `/rest/v1/rpc`.
- **Hosted project rebuilt from the repo** (2026-10-28). `SpeechRecorderScratchPad`
  was reset to the repo migrations; the draft tables were empty. **The reset also
  deleted both `auth.users` accounts**, and with them their profiles: one speaker +
  coordinator, one speaker. They need to be recreated in the Supabase dashboard
  (Authentication → Users), then have their roles set on `profile`. Their usernames and
  roles were saved outside the repo before the reset.
- **Google Drive adaptor parked** (decided 2026-10-28; superseded 2026-12-02 by the
  broker's Drive backend, and the browser adaptor removed 2026-12-08). `StorageAdaptor/src/google-drive-storage-adaptor.ts`
  stays in the package but is out of MVP scope. The OAuth problems recorded in
  `pr10-review.md` (blocked popups, hang when the popup is closed, 60-minute implicit-grant
  token expiry) are not being worked on.
- **StorageAdaptor is wired into the Angular app** via a `file:` dependency (implementation-plan open question 16).
- **Community config is loaded at runtime** from `community-config.yaml` rather than hardcoded.
- **Authentication provider: Supabase**, behind the provider-neutral `AuthenticationProvider` interface. `AuthenticationService/` (an empty Cloudflare Worker scaffold) is unused.
- **Anonymous contributors are not allowed** (2026-07-14). Every recording must be attributed to a registered speaker account.
- **Styling approach resolved as SCSS + Angular Material.**
- **Review decisions** (2026-10-29): reviewer corrections are stored on the review
  (`review_decision.corrected_text`), not as a new prompt, since a misreading means the
  reading was wrong, not the prompt. A corrected clip is valid and done. Reviewers may
  review their own clips. They see who recorded and who reviewed each clip by display
  name, and can filter by speaker and language. (An earlier same-day decision to hide
  speakers was reversed.) Playback is deferred.
- **Database roles now match the route roles** (2026-10-29): only coordinators manage
  prompts, and only reviewers record review decisions (`20261030120000_prompt_editing.sql`).
- **Editing a used prompt's text creates a new version** (decided 2026-10-29). Changing the
  spoken text of a prompt that was recorded or skipped retires it and creates a linked
  new version, so speakers record the corrected text and old clips keep the text they
  were read from. Metadata is edited in place. Retiring is a toggle, except for
  replaced versions.
- **"Sentence" renamed to "prompt" throughout** (2026-10-28, branch `dev.dl/refactor`),
  to match the database. This covers the Angular app (models, services, components,
  the `/sentences` route, now `/prompts`, and user-facing text), StorageAdaptor (types,
  `listPrompts`, `promptId`, mock data, and storage paths
  `recordings/{promptId}/{clipId}.wav`), and the spec documents. Historical identifiers
  such as `target_clips_per_sentence` were kept. The Google Drive adaptor's folder is
  now `prompts/`, which doesn't matter while that adaptor is parked.
- **Specs folder renamed** (2026-10-28): `Docs/` is now `internal_documentation/`.
  References in `CLAUDE.md`, the README, and code comments were updated to match.
- **Self sign-up is off in `supabase/config.toml`** (`enable_signup = false`), matching
  the coordinator-creates-users decision. Hosted projects have to be switched off
  separately in the dashboard (see the Supabase setup guide); the scratch pad still
  allows sign-up.
- **`community-config.example.yaml` uses placeholders** for the Supabase URL and key,
  so copies don't silently use the frequently-wiped scratch pad. The scratch-pad values
  aren't kept in the repo; developers get them from the team and put them in their
  git-ignored `community-config.yaml`.

---

## 4. Consolidated `// TODO` / `// QUESTION` list, by file

### `src/app/core/models/clip.ts`

- ~~**TODO:** enforce the 150-char limit on skip reasons.~~ **Resolved:** `MAX_SKIP_REASON_LENGTH` limits the input field, and `ClipService.skipPrompt()` trims to it.

### `src/app/core/models/export.ts`

- ~~**QUESTION:** PRD 6.5 also mentions "CommonVoice TSV", but only `everyvoice`/`json` are implemented (`StorageAdaptor/src/types.ts`) — implementation-plan open question 7.~~ **Resolved (2026-12-08):** not written. `metadata.psv` and `clips.json` already cover what's needed.

### `supabase/functions/storage/export.ts`

- ~~**QUESTION:** does EveryVoice accept basenames with folders in them (`recordings/12/<clip id>`)?~~ **Resolved (2026-12-02):** yes; a flat `wavs/` layout is offered for zips too.

### `src/app/features/export/export-zip.ts`

- ~~**TODO:** download the next clip while the current one is written, to go faster.~~ **Done (2026-12-08):** up to 3 clips download ahead.

### `src/app/features/export/zip-download/zip-download.ts`

- ~~**QUESTION:** should the app count what it has exported this month, beyond warning about egress?~~ **Resolved (2026-12-02):** the warning is enough for now.

### `src/app/core/models/prompt.ts`

- ~~**QUESTION:** the `Prompt` model doesn't match the Supabase table.~~ **Resolved:** it now mirrors a `next_prompts` row (int4 `id`, `secondaryText`, `languageId`, `datasetId`, `categoryId`, `externalId`, `previouslyRecorded`). Generated Supabase types could replace the hand-written row interfaces in `prompt.ts` later.

### `src/app/core/models/speaker.ts`

- ~~**TODO:** "replace with a real authenticated user once auth is built". This is now stale: auth is built and clips use the signed-in user's UUID. The comment and the `Speaker` type should be reconciled with `AuthSession.user`.~~ **Resolved (2026-12-08):** `core/models/speaker.ts` (`Speaker`, `Role`) was removed. Nothing used it: clips take the signed-in user's id, and roles come from `core/auth`.

### `src/app/core/models/session.ts`

- ~~**QUESTION:** `DEFAULT_BATCH_SIZE` vs. `targetClipsPerSentence`.~~ **Resolved:** `target_clips_per_sentence` was abandoned and removed from the codebase (commit `c70913f`).

### `src/app/core/storage/provide-storage-adaptor.ts`

- ~~**TODO:** `google_drive` backend falls back to the memory adaptor.~~ **Resolved (2026-12-02):** backends are no longer chosen in the browser. Google Drive will sit behind the storage broker (see `supabase/functions/storage/index.ts`).
- ~~**QUESTION:** should production builds refuse `memory` storage with Supabase sign-in?~~ **Resolved (2026-12-02):** that combination no longer exists. Memory is used only without Supabase.

### `src/app/core/storage/device-copy-storage-adaptor.ts`

- ~~**TODO:** write the same per-clip JSON as the broker.~~ **Done (2026-12-08):** both use `clipMetadata` from `StorageAdaptor/src/clip-metadata.ts`.
- ~~**TODO:** tell the speaker when the device copy fails but the upload works (only the upload's failure is shown today).~~ **Done (2026-12-09):** the adaptor reports each save's device-copy error to `DeviceCopyService.lastFailure`, and the Record page's "submitted" message then says the copy on this computer wasn't saved, and why (it stays until dismissed).

### `src/app/core/services/clip.ts`

- ~~**TODO:** skipped prompts are stored in memory only.~~ **Resolved:** skips are inserted into `prompt_skip_record`.
- ~~**QUESTION:** `seenPromptIds()` has no data source.~~ **Resolved:** removed; `next_prompts` leaves out recorded and skipped prompts.
- **TODO:** without Supabase, skips aren't saved anywhere.
- ~~**QUESTION:** `storagePath()` duplicates the adaptors' path layout.~~ **Resolved (2026-12-08):** it uses the shared `clipPaths`, as the broker and the device copy do, so they can't drift apart.
- ~~**TODO:** expand tests to cover the Supabase inserts with a mocked client (`clip.spec.ts`).~~ **Done (2026-12-08):** the `clip_record` row, no insert when the audio failed, a failed insert as the last save error, and skip reasons. Service specs share a fake client, `src/testing/fake-supabase.ts`.

### `src/app/core/services/prompt.ts`

- ~~**TODO:** replace the mock prompts with Supabase queries.~~ **Resolved:** `nextPrompts()` calls `next_prompts`; the mock data moved to `mock-prompts.ts` for deployments without Supabase.
- ~~**TODO:** expand tests to cover the Supabase path with a mocked client (`prompt.spec.ts`).~~ **Done (2026-12-08):** `next_prompts` arguments and excluded ids, filter choices, and a failed query.

### `src/app/core/services/mock-prompts.ts`

- **TODO:** the mock has no recording history, so recorded and skipped prompts are offered again in later batches.

### `supabase/functions/accounts/index.ts`

- **TODO:** optional Google sign-in with an email allowlist, for operators who want verified emails.
- **TODO:** QR codes for invite links, for in-person sign-up sessions.

### `src/app/features/admin/admin-page.ts`

- ~~**TODO:** usage stats (clips recorded today, total clips, prompts complete) — PRD 6.6.~~ **Resolved (2026-10-30):** the Analytics section (`features/stats/admin-analytics.ts`), plus a personal My activity page. A prompt counts as reviewed once it has a valid clip.

### `src/app/features/stats/admin-analytics.ts`

- ~~**QUESTION:** the analytics spec asked for "reviewed / assigned" per reviewer, but clips aren't assigned; everyone reviews from one shared queue. Decided (2026-10-30) to rank reviewers by reviews submitted and show the shared backlog once. Revisit if review assignments are added.~~ **Confirmed (2026-12-09):** keep the shared queue; add assignments only if a community asks.

### `src/app/features/stats/analytics/chart-theme.ts`

- ~~**TODO:** the app is light-only (`color-scheme: light`); charts already re-read the theme on a `prefers-color-scheme` change, which matters once dark mode is allowed.~~ **Resolved** (2026-10-30): the app now follows the system's light or dark setting, so the charts' re-theming is in use.

### `supabase/migrations/20261106120000_usage_stats.sql`

- ~~**FIXME:** changing a review decision moves its `reviewed_at`, so My activity's daily "reviews" counts show the day of the latest change, not of the first review. (The community daily chart this first applied to was removed.)~~ **Decided (2026-12-08): kept as it is.** Only `reviewed_at`, the time of the latest decision, is stored. Changing a decision is that day's work, exports only need the latest decision, and the only thing affected is a reviewer's own daily chart. A separate first-review date was tried and dropped as not worth a column and trigger.

### `src/app/features/stats/format-duration.ts`

- ~~**QUESTION:** is one decimal place of hours precise enough for planning a TTS dataset? (Used by My activity only; the Admin analytics show "Xh Ym" via `analytics/format.ts`.)~~ **Decided (2026-12-09):** yes, for a speaker's own progress.

### `src/app/features/export/export-page.ts`

- ~~**QUESTION:** whether export should happen inside the app at all — implementation-plan open question 6.~~ **Resolved (2026-12-02):** in the app (PRD 5.4 Option A), now built (see §1).
- ~~**TODO:** list earlier exports.~~ **Done (2026-12-08):** `export-history/` (see §1).

### `src/app/features/export/export-history/export-history.ts`

- ~~**QUESTION:** only the last 20 exports are listed, and older ones can't be reached from the page. Enough, or should older exports be pageable?~~ **Resolved (2026-12-08):** list the last 10 for now; older ones stay in storage under `exports/`.

### `src/app/shared/audio-view/audio-view.ts`

- ~~**TODO:** use it in the Review page's clip player too (PRD 6.4).~~ **Done (2026-12-08):** the Review page's "Waveform" row (`clip-waveform/`), see §1. Its player stays separate; only the Record page uses `AudioView` as the player.

### `src/app/features/record/prompt-display/prompt-display.ts`

- **TODO:** text sizes are picked by character count. Measuring whether the text fits would also handle wide scripts and many stacked diacritics.

### `src/app/features/record/record-page/record-page.ts`

- ~~**TODO:** filtering already-seen prompts client-side.~~ **Resolved:** `next_prompts` does it server-side. The page only excludes prompts already in the current, unsubmitted batch.
- ~~**TODO:** warn before leaving a batch with recordings that weren't submitted.~~ **Done (2026-12-08):** an in-app dialog when moving to another page, and the browser's prompt when closing or reloading (see §1).

### `src/app/features/record/recording-controls/recording-controls.ts`

- ~~**QUESTION:** PRD 5.1 step 7 calls the per-prompt button "Submit", but step 9 also submits the whole batch. The per-prompt button is "Accept" and the batch button is "Submit recordings".~~ **Confirmed (2026-12-09):** keep the names; the PRD's wording could be updated to match.

### `StorageAdaptor/src/config.ts`

- **TODO (2026-12-10):** keep the skip and invalid reasons in the database instead of
  `community-config.yaml`, so coordinators can edit them from the site. Today a change
  means editing the file on the server (no rebuild; it's read on the next page load).
  Reasons are saved as text, so earlier records are never lost, but a renamed reason
  shows up as two different reasons. Sketch: a coordinator-only settings table (RLS), a
  "Reasons" section on the Admin page to add, rename, reorder and retire reasons, and
  the YAML lists as the starting values. The Supabase address, sign-in type and device
  copy stay in the file, because they're read before sign-in. The PRD has the
  coordinator "configure the instance" and the operator edit the YAML, so this fits it,
  but it's new work: wait until coordinators need to change reasons often.

### `src/app/features/review/review-page.ts`

- ~~**TODO:** single-click valid/invalid, filters by prompt/status/date.~~ **Resolved:** built (see §1).
- ~~**TODO:** audio playback~~ **Resolved (2026-12-02):** played through the storage broker (`clip-player`).
- ~~**TODO:** a waveform (PRD 6.4), in `clip-player/clip-player.ts`.~~ **Done (2026-12-08):** a row under the clip (`clip-waveform/`), see §1.
- ~~**TODO:** keyboard shortcuts for faster review.~~ **Done (2026-12-08):** see §1.

### `src/app/features/record/skip-prompt-dialog/skip-prompt-dialog.ts` (was `skip-prompt/skip-prompt.ts`)

- ~~**QUESTION:** a skip reason stays optional. Should choosing one be required when the config lists reasons?~~ **Decided (2026-12-09):** keep it optional. Skipping should stay quick, and a required choice tends to get the first option clicked.
- ~~**QUESTION:** where does PRD 6.4's "filter by contributor" go?~~ **Resolved (2026-10-29):** on the Review page. Reviewers now see who recorded each clip and can filter by speaker.

### `supabase/migrations/20261103120000_review_people.sql`

- ~~**QUESTION:** new accounts get their email address as their display name.~~ **Resolved:** invited people get the display name the coordinator chose (taken from the user metadata in `create_profile_for_new_user()`, `20261104120000_accounts.sql`), and coordinators can change it on the Admin page. Only dashboard-created accounts still default to their email.

### `src/app/features/prompt-management/prompt-management-page.ts`

- ~~**TODO:** CSV/text upload with language/dataset/domain metadata.~~ **Resolved:** built as PRD 5.2 Option A (see §1).

### `supabase/migrations/20261031120000_dataset_management.sql`

- ~~**QUESTION:** moving a dataset's prompts to a new language or category leaves the old one in place, even if nothing uses it any more. Should unused languages and categories be cleaned up, or hidden from the dropdowns?~~ **Resolved (2026-12-08):** hidden from the Record page's filters only (`recordableFilterOptions()`), since they'd only lead speakers to "no prompts left". Coordinators still see them, so they can be reused.

### `src/app/core/services/prompt-import.ts`

- ~~**TODO:** expand tests to cover the Supabase inserts with a mocked client (the page spec uses a fake service).~~ **Done (2026-12-08):** new language and dataset rows, the `import_prompts` call, stopping when a row can't be created, and `match_uploaded_prompts` only for prompts with an external id.

### `supabase/migrations/20261029120000_allow_prompt_management.sql`

- ~~**TODO:** editing and retiring prompts.~~ **Resolved** in `20261030120000_prompt_editing.sql`.

### `src/styles.scss`

- ~~**QUESTION:** prompts are set in BC Sans for every community. It covers BC's Indigenous orthographies, but not syllabics or every other writing system. Should `community-config.yaml` be able to name a different prompt font?~~ **Resolved (2026-12-08):** yes, `community.prompt_font` (family and font file), with BC Sans as the default. No per-language fonts until a community needs them.

### `src/index.html`

- ~~**QUESTION:** the Material Icons font still loads from Google Fonts (text fonts are now self-hosted), so icons are missing offline and every visit contacts Google. Self-host it too?~~ **Resolved (2026-12-08):** yes. It comes from the `material-icons` npm package (1.13.14, Apache-2.0, added to `third-party-notices.txt`), loaded in `angular.json`. All 28 icon names the app uses were checked against the font's list.

### `src/app/layout/nav.html`

- **TODO:** add profile self-management actions to the account menu once their requirements are defined.

### `src/app/layout/storage-status.ts`

- ~~**QUESTION:** the PRD doesn't specify a storage status display. Assumed a toolbar icon for every signed-in user, checked on load, on click, on reconnecting and after each submit (no polling, since WebDAV's health check lists the root folder on each call). Should speakers see it, or only coordinators/admins?~~ **Decided (2026-12-09):** keep it for everyone; speakers lose work if storage is down.
- ~~**QUESTION:** a failed save also turns the icon red when the audio saved but the Supabase clip record didn't. Assumed that's right, since the batch wasn't saved either way. Should the icon cover only the storage backend?~~ **Decided (2026-12-09):** keep it; the batch wasn't saved either way, and the tooltip gives the reason.
- **FIXME:** Material has no "success" color role, so the "ok" icon uses `--mat-sys-primary`.

### `src/app/layout/storage-status.spec.ts`

- **TODO:** expand tests (tooltip display, loading spinner).

### `StorageAdaptor/src/types.ts`

- ~~**TODO:** the `listPrompts` comment questions whether prompts belong behind the storage adaptor. Now decided: they don't. Prompts live in Supabase, so `listPrompts` can eventually be removed from the interface.~~ **Done (2026-12-08):** `listPrompts`, the package's `Prompt` and `PromptFilter` types, and their mock files (`mock/prompts.ts`, `mock/promptFilters.ts`) were removed. The ADR's interface listing has a note saying so.

### `StorageAdaptor/src/google-drive-storage-adaptor.ts` (removed 2026-12-08)

- ~~**TODO:** save state before re-load.~~ **Gone (2026-12-08):** the adaptor was removed; the broker keeps the Drive connection on the server.

### `StorageAdaptor/src/types.ts` (metadata)

- ~~**TODO:** replace the per-speaker metadata file with per-clip JSON files (decided 2026-12-02, §3).~~ **Done (2026-12-08):** the broker and the device copy write per-clip JSON (`clip-metadata.ts`), the browser adaptors that wrote the per-speaker file were removed, and the daily snapshot gathers it all.

### `supabase/functions/storage/index.ts`

- ~~**TODO:** S3 (presigned links) backend.~~ **Done (2026-12-02):** `backends/s3.ts`; tried live 2026-12-08 (recording, playback, export).
- ~~**TODO:** WebDAV backend.~~ **Done (2026-12-02):** `backends/webdav.ts`, using the package's `WebDAVFolder`; live test pending.
- ~~**TODO:** Google Drive backend (the coordinator's server-held token).~~ **Done (2026-12-02):** `backends/drive.ts` and `backends/google-drive-connection.ts`; tried live 2026-12-08.

### `supabase/functions/storage/backends/transfer.ts`

- ~~**TODO:** check how large a request body Edge Functions accept.~~ **Done (2026-12-08):** 10 MB bodies arrive in under 3 s; clips are at most 30 s (about 5.8 MB at 96 kHz).

### `supabase/functions/storage/backends/webdav.ts`

- ~~**TODO:** try it against a live server.~~ **Done (2026-12-08):** Delasie tried it live while reviewing PR #28.

### `supabase/functions/storage/backends/google-drive-connection.ts`

- ~~**QUESTION:** finishing the sign-in doesn't re-check that the person is still a coordinator.~~ **Resolved (2026-12-02):** it now does. Google's redirect doesn't carry the app sign-in, so the broker looks up the person named in the signed state and only saves the connection if they're still an active coordinator; otherwise the Admin page says "Only coordinators can connect Google Drive." (`?drive=not_allowed`).

### `StorageAdaptor/src/google-drive-folder.ts`

- ~~**TODO:** `listAt` follows only the first page (100 entries).~~ **Done (2026-12-08):** Drive listings follow every page, as do Supabase Storage's (which stopped at 1,000).

### `supabase/functions/storage/backends/s3.ts`

- ~~**TODO:** list folders with more than 1,000 entries.~~ **Done (2026-12-02):** `S3Folder.list` follows every page.

### `StorageAdaptor/src/webdav-storage-adaptor.ts` (removed 2026-12-08)

- ~~**TODO:** should constructor errors be thrown or handled by the caller?~~ **Resolved:** neither. Failures become an error status that saves and `healthCheck()` report (shown by the storage status indicator), and `healthCheck()` re-checks so the adaptor can recover. Unknown failures (network/CORS, 5xx) now map to `connection_failed` instead of leaving saves waiting forever.
- ~~**TODO:** get the token (token auth).~~ **Removed for now:** the stub sent an empty bearer token. Replaced by a TODO in the constructor to add token auth, so passwords needn't sit in the public config.
- **TODO** (`StorageAdaptor/src/webdav-folder.ts`, reworded 2026-12-09): token auth only if a WebDAV server requires it. The password is now a broker secret, not in the public config, so it's no longer needed to keep it private.
- ~~**FIXME:** servers without LOCK support get no protection against a metadata write from another tab or device.~~ **Gone (2026-12-08):** the adaptor and its per-speaker file were removed; the broker writes one JSON file per clip.

### `StorageAdaptor/src/config.ts`

- ~~**QUESTION:** the WebDAV username/password are read from the public community config.~~ **Resolved (2026-12-02):** no storage settings are read from the public config any more; WebDAV will sit behind the storage broker, with its credentials as broker secrets.

### `src/app/core/docs.ts`

- ~~**TODO:** the docs site isn't hosted at `https://speech-recorder.everyvoice.ca` yet (planned 2026-12-02), so the app's links to it don't work.~~ **Decided (2026-12-09):** GitHub Pages, by `.github/workflows/docs.yml` (with `docs/static/CNAME`). **TODO:** switch Pages on (Settings > Pages > Source: GitHub Actions) and add the DNS records; the links work after that.

### `src/app/core/services/audio-recorder.ts` and `audio-recorder.spec.ts`

- ~~**QUESTION:** a speaker whose microphone is below the configured rate produces lower-rate clips, so the dataset can have mixed rates. Block recording, flag those clips, or resample at export?~~ **Decided (2026-12-09):** keep recording; the Record page tells the speaker (`savedBelowConfiguredRate`), and exports count clips per sample rate (shown after an export, and in `export.json` and the README).
- **TODO:** test resampling between real rates in a browser (capture itself is covered by the Playwright tests since 2026-12-08).

### `scripts/setup-site.sh`

- **TODO:** move from `--linked`/`--project-ref` to `--remote=<ref>` before Supabase CLI v4 (v3 warns they will be removed), then let the version check allow v4. Added 2026-12-15.

### Previously listed, no longer tagged in code

These items appeared in the previous version of this list, but their comments are no longer in the code. They're kept here so they aren't lost, since the work is still outstanding:

- ~~Data APIs and Supabase RLS must enforce the same authorization as the route guards (was `authentication-state.service.ts`).~~ **Resolved:** all 12 tables have row-level security, the Edge Functions check roles themselves, and since 2026-12-08 the database tests in CI check some of the policies (prompt uploads, skips).
- ~~Should coordinators, reviewers, or operators also be allowed to record?~~ **Resolved (2026-12-02):** only speakers record, which is what `authorization-policy.ts` already enforces. Someone who needs to record as well gets the speaker role too.
- ~~Password reset and OAuth on the login page.~~ **Resolved:** coordinator reset links replace email resets. OAuth remains a possible add-on (see §2).
- ~~Browser clients must only use a Supabase anon/publishable key, and coordinator user administration needs a server-side/Edge Function path with the service-role key (was `StorageAdaptor/src/auth/types.ts`).~~ **Resolved:** the browser only has the publishable key; account administration goes through the `accounts` Edge Function, and storage through the `storage` broker, both with the service-role key on the server.
- `ConfigService` config was hardcoded (was `config.ts`). **Resolved:** config is now fetched at runtime.

### `supabase/migrations/20261028120100_create_prompt_and_clip_tables.sql`

- ~~**TODO:** add a `review_decision` table.~~ **Resolved:** added, one decision per clip.
- ~~**QUESTION:** is `prompt.external_id` unique within a dataset? Assumed yes.~~ **Resolved (2026-12-08):** yes, among active prompts. Re-uploading an external id leaves an unchanged prompt alone and, if the coordinator chooses, updates one with new text (see the Upload tab).
- ~~**QUESTION:** what was the hosted draft's `prompt.text_id` for?~~ **Resolved:** dropped. `external_id` covers linking prompts to other systems, and nothing else needed grouping.
- ~~**TODO:** index `clip_record (prompt_id)`.~~ **Resolved:** added in `20261030120000_prompt_editing.sql` for the Prompts page's usage counts. The Supabase performance advisor lists it, along with other unindexed foreign keys, as INFO. Those others are on columns that are rarely deleted or joined on (prompts are retired, not deleted), so they're deliberately left unindexed.
- ~~**QUESTION:** when are `speaker_prompt` rows written, and how does an invalid clip return its prompt to the pool?~~ **Resolved:** `speaker_prompt` was replaced by `prompt_skip_record`, and availability is derived in `next_prompts` (see §3). Its `previously_recorded` flag supports the "you've recorded this before, re-recording is fine" note.
- ~~**QUESTION:** should reviewers be prevented from reviewing their own clips?~~ **Resolved (2026-10-29):** no. Reviewers may review their own clips, to suit small communities.
- ~~**TODO:** allowed skip reasons should come from the community configuration (the Record page collects one free-text reason today).~~ **Done (2026-12-08):** `recording.skip_reasons` and `recording.allow_other_skip_reason` (see §1).
- ~~**TODO:** coordinator write access to reference data and prompts.~~ **Resolved:** uploading, editing, and retiring prompts and datasets are done, along with renaming datasets and moving a dataset's prompts to a new language or category. Renaming a language or category for every dataset at once, or deleting one, isn't built.

---

## 5. Top open questions needing a human decision

**Decided together on 2026-12-09** (each is also marked in §4):

1. **Mixed sample rates:** recording continues below the community's rate. The Record
   page tells the speaker, and each export counts its clips per sample rate (shown on
   the Export page when there's more than one, and written to `export.json` and the
   README). EveryVoice resamples when preprocessing.
2. **A deployment without sign-in:** production builds refuse `authentication:
{ type: none }` with a startup error that links to the Supabase setup guide
   (`core/startup-error.ts`). Development and QAT builds still allow it.
3. **The docs site:** GitHub Pages at `speech-recorder.everyvoice.ca`, published by
   `.github/workflows/docs.yml`. `speechrecorder.everyvoice.ca` should forward to it;
   Pages serves only one custom domain, so the forwarding has to happen at the DNS
   provider (a redirect rule), not with a plain CNAME.
4. **Skip reasons:** stay optional.
5. **The storage status icon:** stays as it is, for everyone, and red for any failed save.
6. **CLAUDE.md:** now describes the existing sign-in, container build and workflows, and
   asks before adding new ones.
7. **Smaller ones:** "3.4 h" stays; the shared review queue stays (no assignments); the
   "Accept" / "Submit recordings" names stay (the PRD's wording could be updated).

No open questions remain in the code.

**Earlier (all resolved)**, ranked by how much they blocked the Supabase + S3 MVP:

1. ~~**S3 (and WebDAV) credentials are exposed to the browser.**~~ **Resolved (2026-12-02 to 2026-12-08):** the storage broker Edge Function is built and holds every backend's credentials as secrets; the browser gets only short-lived links. Original text: The S3 adaptor runs client-side with
   `access_key_id`/`secret_access_key` read from `community-config.yaml`, which the app
   fetches publicly. Any visitor could read the bucket keys. Before the MVP ships, audio
   uploads need per-user credentials. Options: Supabase Storage's S3-compatible endpoint
   authenticated with the user's session (needs verifying against the current Supabase
   docs), presigned upload URLs from an Edge Function, or short-lived scoped credentials.
   This choice also determines how RLS ties clip objects to `auth.users.id`.
2. ~~**Role matrix for recording.** Can non-speaker roles record?~~ **Resolved (2026-12-02):** no, only speakers record (§3).
3. ~~**Export flow: in-app vs. external (Q6).**~~ **Resolved (2026-12-02):** in the app (§3).

---

## 6. Suggested next steps (2026-12-09)

1. **Check the daily snapshot on S3.** The first run (2026-12-09) hit pg_net's 5 s
   timeout before the broker replied. Apply `20261209120000_snapshot_timeout.sql`, then
   check the 2026-12-10 09:00 UTC run (Storage options page, "Daily snapshot") and the bucket's
   `metadata/` folder.
2. ~~**Decide the open questions in §5.**~~ **Done (2026-12-09).** The broker change
   (sample-rate counts in exports) needs deploying: `supabase functions deploy storage`.
3. **Get ready for a pilot community:**
   - decide where the app is hosted (the repo has a container build, `Dockerfile` and
     `compose.yaml`); the docs site goes on GitHub Pages (decided 2026-12-09), once Pages
     is switched on and the DNS records are added;
   - walk through `docs/docs/supabase-setup.md` on a fresh Supabase project, as a new
     operator would, and fix what's unclear;
   - try a zip export on WebDAV and Google Drive (only S3 and Supabase Storage so far).
4. **Usability with real speakers and reviewers**: one recording session and one review
   session, then adjust. Their feedback should drive what's built next, rather than the
   items in §2.
5. **Smaller follow-ups**, when convenient: ~~tell speakers when the device copy fails~~
   (done 2026-12-09); time an upload batch and a large export; a shared
   page-layout class (§2); storage status icon tests.
6. ~~**Clean-up:** delete merged branches.~~ **Done (2026-12-09):** GitHub only has
   `main`; the merged `dev.ap/*` branches were deleted locally. Other people's local
   branches (`dev.swl/*`, `dev.delT/*`, `dev.dl/refactor`) and two unmerged ones
   (`dev.ap/cf-worker`, `dev.ap/google-drive.file`) were kept.
