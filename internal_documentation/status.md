# Status — SpeechRecorderUI and StorageAdaptor (basic first version)

**Date:** 2026-10-28
**Scope:** Angular front end (`SpeechRecorderUI/`), the `StorageAdaptor/` package it
consumes (storage backends, config parsing, and the provider-agnostic browser
authentication layer in `StorageAdaptor/src/auth/`), and the Supabase project in
`supabase/`. Angular has provider composition, Supabase password sign-in, role-aware
navigation, route-level RBAC re-verification, runtime-loaded community config, and clip
saving through the configured storage adaptor. Prompts, recording history, and
coordinator administration are not yet backed by Supabase.

**MVP target (decided 2026-10-28):** everything running on Supabase (Auth + Postgres as
the application DB), with the existing S3 storage adaptor holding the audio and plugged
in to the Supabase data model. Google Drive is parked (see §3).

**Tooling:** Supabase CLI v2.122.0 (installed at `~/.local/bin/supabase`), linked to
the hosted project. `supabase start` (a local stack) needs Docker, which isn't
installed. The CLI's direct Postgres connection (ports 5432/6543) is blocked on the
VPN, but `supabase db query --linked` still works there because it goes over HTTPS.

**Build health (2026-12-01, `SpeechRecorderUI/`):** `ng build` passes. The initial bundle
is 1.18 MB, so the 500 kB warning budget still fires; the error ceiling was raised from
1.1 MB to 1500 kB (matching `dev.ap/ui-style`). Most of the growth since 2026-10-28 comes
from the StorageAdaptor package (WebDAV/S3 clients) being bundled eagerly via
`provideStorageAdaptor()`. **TODO:** lazy-load the adaptor backends so only the configured
one is downloaded. `ng test` passes: 19 files, 48 tests, 2 skipped. `StorageAdaptor/`:
`npm test` passes (10 files, 104 tests); `npm run typecheck`, `npm run lint` and
`npm run build` pass.

**CI:** `.github/workflows/test.yml` runs on every push and pull request, on Node LTS
to match the Dockerfile. `StorageAdaptor`: `npm run typecheck` then `npm test` (Vitest
doesn't type-check, so type errors would otherwise only surface when the UI job's
`postinstall` builds the adaptor). `SpeechRecorderUI`: `npm ci` (which builds the adaptor)
then `ng test`. The StorageAdaptor job also runs `npm run lint`. It does not run the UI
production build.
**QUESTION:** CLAUDE.md says not to add CI unless the PRD/ADR calls for it, and neither
does. The workflow was added with the WebDAV work (PR #22); keep it, and update
CLAUDE.md/ADR to say so, or drop it?

**Previous build health:** On 2026-10-28, after `npm ci` in both packages (a fresh checkout was
missing `@supabase/supabase-js` in `node_modules`, even though it was declared in
`package.json`/`package-lock.json`, so builds failed until it was installed):

- `SpeechRecorderUI/`: `npm run build` passes, with the existing initial-bundle budget
  warning (1.02 MB vs. 500 kB warning budget; the production error ceiling is 1.1 MB
  to accommodate the Material menu). `ng test` passes: 18 files, 44 tests, 2 skipped
  (`ClipService` dedupe tests in `clip.spec.ts`).
- `StorageAdaptor/`: `npm test` passes (9 files, 85 tests); `npm run typecheck` and
  `npm run build` are green. **`npm run lint` fails with 1 error:** unused `credentials`
  parameter in `src/auth/no-op-authentication-provider.ts:27`.

## 1. What's implemented

**Scaffold** — Angular 22 workspace via `ng new` (standalone, zoneless, SCSS, no SSR/static SPA, routing), Angular Material throughout. `angular.json` uses `@angular/build:application`; no `server.ts`.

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

**Storage adaptor composition** (`src/app/core/storage/provide-storage-adaptor.ts`) —
`STORAGE_ADAPTOR` is selected from the config's `backend.type`: `memory`, `local`, `s3`
or `webdav` (each optionally teed with a local backup when `local_backup` is set), and
`google_drive`, which currently falls back to the memory adaptor.

**WebDAV backend** (`StorageAdaptor/src/webdav-storage-adaptor.ts`) — saves audio to
`{root_folder}/recordings/{prompt_id}/{clip_id}.wav` and appends metadata to
`{root_folder}/metadata/clips-{speaker_id}.json`, like the other adaptors. Connects with
an optional username/password (e.g. a Nextcloud public or private folder); the server
must send CORS headers (listed in the class comment). A failed connection check sets an
error status (`authentication_failed`, `insufficient_permission`,
`incorrect_configuration` or `connection_failed`) that saves report, and `healthCheck()`
re-checks so the adaptor recovers once the server is fixed. Metadata updates are queued
within the tab and, on servers that support it, done under a WebDAV lock; entries are
replaced by `clipId`, so retrying a failed batch doesn't duplicate them. A batch with
failed uploads writes metadata only for the clips that uploaded, then throws.

**Domain models** (`src/app/core/models/`) — `Prompt`/`PromptFilter`, `ClipRecord`/`SkippedPrompt`, `ReviewDecision`/`ReviewStatus`, `RecordingSession`/`DEFAULT_BATCH_SIZE`, `Speaker`/`Role`, `ExportFormat`/`ExportOptions`/`ExportResult`, `CommunityConfig`.

**Core services** (`src/app/core/services/`):

- `PromptService` — 10 mock prompts; `listPrompts()` supports language/dataset/domain/pattern filters, randomize, limit.
- `ClipService` — saves recordings through the configured `StorageAdaptor`. Skips are kept in memory only. `seenPromptIds()` currently has no data source (it logs a warning), so per-speaker dedupe doesn't work at the moment; its two tests are skipped.
- `AudioRecorderService` — wraps `getUserMedia` + `MediaRecorder` + an `AnalyserNode`-based level meter behind signals.

**Record feature** (`src/app/features/record/`) — the one fully-built flow (PRD 5.1): loads a batch of up to 5 prompts, record → stop → playback → submit/re-record, skip-with-reason, minimum-duration quality check, live level meter, `space`/`enter` keyboard shortcuts, batch-complete congratulations screen. Split into `record-page` (container) + `prompt-display`, `recording-controls`, `batch-progress` (presentational).

**Placeholder routes** — `PromptManagementPage`, `ReviewPage`, `ExportPage` (all "Coming soon" + a `TODO`/`QUESTION`), `AdminPage` (shows the community name/language from `ConfigService`, otherwise "Coming soon").

**Routing and RBAC** — `/login`, `/record`, `/prompts`, `/review`, `/export`, and
`/admin` are lazy-loaded via `loadComponent`; `''` redirects to `/login`. Protected
routes refresh the provider session/profile before every navigation. Anonymous users
return to `/login` with a safe return URL; authenticated but unauthorized users see
`/access-denied`. Sign-in (or a restored session visiting `/login`) opens the first
permitted feature: speaker → Record; coordinator → Prompts; reviewer → Review;
operator → Admin. A safe requested return URL is still honoured, and an authenticated
user with no application role sees `/access-denied`. Current policy: speaker → Record;
coordinator → Prompts/Export; reviewer or coordinator → Review; coordinator or
operator → Admin.

**App shell / navigation** (`src/app/layout/nav.ts`) — a header showing the active
community's name and only the links the current profile allows. Authenticated users get
an account menu (display name, username, Logout); anonymous users see Login only.
Hiding links is UX only; data APIs must enforce equivalent authorization and RLS.

**Storage status indicator** (`src/app/layout/storage-status.ts`) — a toolbar icon for
signed-in users, shown next to the account menu, that reports the storage backend's
`healthCheck()` result (ADR-001). It shows `cloud_done` when ok, `cloud_off` when not ok
or when the check throws, and a spinner while checking. The tooltip/accessible name
carries the adaptor's message (e.g. "authentication failed"). It checks once on load and
again on click; there is no polling. It is loaded with `@defer (on idle)` to keep it out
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

**Login page** (`src/app/features/login/`) — Material email/password form backed by
`AUTHENTICATION_PROVIDER`. `AuthenticationStateService` restores the session,
subscribes to auth changes, and exposes state to Angular.

**Authenticated recording attribution** (`record-page.ts`) — recorded and skipped clips
use the signed-in user's UUID.

**Tests** — one spec per model-backed service/component, mostly "creates successfully" plus some behavior assertions, and focused coverage for auth provider composition, the Supabase client token, and `defaultRouteForRoles()`. Intentionally not exhaustive, per `CLAUDE.md`.

**Documentation site** (`docs/`) — a Docusaurus 3.10.2 (TypeScript) site, with the
docs served at the site root. Pages: an introduction, and "Setting up Supabase" (create
a project, `supabase db push`, turn off self sign-up, create the first coordinator,
load prompts, connect the app). `npm run build` and `npm run typecheck` pass. The
README links to it. Hosting isn't set up yet.
- **TODO:** set `url` in `docs/docusaurus.config.ts` once the docs are hosted.

**Data model notes** (`layout.md`, untracked at repo root) — design notes and
justifications for the tables now in the live database.

---

## 2. What was deliberately left basic

- **Authentication has only password sign-in and a minimal account UI.** No password
  reset, OAuth, or profile self-management. Self-registration is deliberately not
  planned: coordinators will create users (see §3).
- **No coordinator user-provisioning path yet.** It needs a server-side path (e.g. a
  Supabase Edge Function using the service-role key); the browser must only ever hold
  the anon/publishable key.
- **Authorization is browser-side only.** Route guards protect navigation, not data;
  RLS policies for future tables are still to be written.
- **Auth0 and Google are not supported by Angular provider composition.** The no-op
  provider grants every role; what a production deployment with auth disabled should do
  still needs a human decision.
- **Prompts are mock data.** The `prompt`, `clip_record`, `prompt_skip_record`, and
  `review_decision` tables and `next_prompts` exist in Supabase, but the app doesn't
  use them yet, so per-speaker dedupe doesn't work
  and skips don't survive a reload.
- **Prompt Management / Review / Export / Admin have no real functionality** — placeholders only.
- **Only a minimum-duration quality check** — no silence/clipping detection (PRD 6.1 asks for both), and no waveform view.
- **No i18n implementation** (explicitly out of scope for v1 per PRD).
- **No CSV/text prompt upload, no GitHub-triggered upload, no dataset export generation, no usage dashboard.**

---

## 3. Recently resolved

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
- **Google Drive adaptor parked** (decided 2026-10-28). `StorageAdaptor/src/google-drive-storage-adaptor.ts`
  stays in the package but is out of MVP scope. The OAuth problems recorded in
  `pr10-review.md` (blocked popups, hang when the popup is closed, 60-minute implicit-grant
  token expiry) are not being worked on.
- **StorageAdaptor is wired into the Angular app** via a `file:` dependency (implementation-plan open question 16).
- **Community config is loaded at runtime** from `community-config.yaml` rather than hardcoded.
- **Authentication provider: Supabase**, behind the provider-neutral `AuthenticationProvider` interface. `AuthenticationService/` (an empty Cloudflare Worker scaffold) is unused.
- **Anonymous contributors are not allowed** (2026-07-14). Every recording must be attributed to a registered speaker account.
- **Styling approach resolved as SCSS + Angular Material.**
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

- **TODO:** enforce the 150-char limit on skip reasons (PRD 5.1 step 4) once the skip UI is built.

### `src/app/core/models/export.ts`

- **QUESTION:** PRD 6.5 also mentions "CommonVoice TSV", but only `everyvoice`/`json` are implemented (`StorageAdaptor/src/types.ts`) — implementation-plan open question 7.

### `src/app/core/models/prompt.ts`

- **QUESTION:** duplicates the `Prompt` shape from `StorageAdaptor/src/types.ts`. The original reason (no package dependency) no longer applies now that the dependency is wired in. This model should follow the Supabase `prompt` table (`text`, `secondary_text`, `language_id`, `dataset_id`, `category_id`, `external_id`, and int4 IDs), ideally using generated Supabase types. It currently has string IDs and a camelCase `secondaryText`, plus `domain`/`source` fields that don't match the table yet.

### `src/app/core/models/speaker.ts`

- **TODO:** "replace with a real authenticated user once auth is built". This is now stale: auth is built and clips use the signed-in user's UUID. The comment and the `Speaker` type should be reconciled with `AuthSession.user`.

### `src/app/core/models/session.ts`

- ~~**QUESTION:** `DEFAULT_BATCH_SIZE` vs. `targetClipsPerSentence`.~~ **Resolved:** `target_clips_per_sentence` was abandoned and removed from the codebase (commit `c70913f`).

### `src/app/core/storage/provide-storage-adaptor.ts`

- **TODO:** `google_drive` backend falls back to the memory adaptor. Parked along with the Drive adaptor (§3).

### `src/app/core/services/clip.ts`

- **TODO:** skipped prompts are stored in memory only. They need a persistent home, which for the MVP means a Supabase table.
- **QUESTION:** `seenPromptIds()` has no data source (the StorageAdaptor has no "recorded prompts" query), so dedupe is currently non-functional. Now answered by `next_prompts` in Supabase, which should replace both this method and the client-side filtering.

### `src/app/core/services/prompt.ts`

- **TODO:** replace the 10 hardcoded mock prompts with queries against the Supabase `prompt` table (open question 4 resolved).

### `src/app/features/admin/admin-page.ts`

- **TODO:** usage stats (clips recorded today, total clips, prompts complete) — PRD 6.6.

### `src/app/features/export/export-page.ts`

- **QUESTION:** whether export should happen inside the app at all is still unresolved — implementation-plan open question 6.

### `src/app/features/record/record-page/record-page.ts`

- **TODO:** filtering already-seen prompts client-side only works with in-memory storage. A Supabase query should exclude them server-side instead.

### `src/app/features/review/review-page.ts`

- **TODO:** audio playback + waveform, single-click valid/invalid, filters by prompt/contributor/status/date (PRD 5.3, 6.4).

### `src/app/features/prompt-management/prompt-management-page.ts`

- **TODO:** CSV/text upload with language/dataset/domain metadata (PRD 5.2, 6.2).

### `src/app/layout/nav.html`

- **TODO:** add profile self-management actions to the account menu once their requirements are defined.

### `src/app/layout/storage-status.ts`

- **QUESTION:** the PRD doesn't specify a storage status display. Assumed a toolbar icon for every signed-in user, checked on load and on click (no polling, since WebDAV's health check lists the root folder on each call). Should speakers see it, or only coordinators/admins?
- **FIXME:** Material has no "success" color role, so the "ok" icon uses `--mat-sys-primary`.

### `src/app/layout/storage-status.spec.ts`

- **TODO:** expand tests (tooltip display, loading spinner).

### `StorageAdaptor/src/types.ts`

- **TODO:** the `listPrompts` comment questions whether prompts belong behind the storage adaptor. Now decided: they don't. Prompts live in Supabase, so `listPrompts` can eventually be removed from the interface.

### `StorageAdaptor/src/google-drive-storage-adaptor.ts`

- **TODO:** save state before re-load. Parked with the Drive adaptor.

### `StorageAdaptor/src/webdav-storage-adaptor.ts`

- ~~**TODO:** should constructor errors be thrown or handled by the caller?~~ **Resolved:** neither. Failures become an error status that saves and `healthCheck()` report (shown by the storage status indicator), and `healthCheck()` re-checks so the adaptor can recover. Unknown failures (network/CORS, 5xx) now map to `connection_failed` instead of leaving saves waiting forever.
- ~~**TODO:** get the token (token auth).~~ **Removed for now:** the stub sent an empty bearer token. Replaced by a TODO in the constructor to add token auth, so passwords needn't sit in the public config.
- **FIXME:** servers without LOCK support get no protection against a metadata write from another tab or device. An ETag `If-Match` write with a retry would cover them.

### `StorageAdaptor/src/config.ts`

- **QUESTION:** the WebDAV username/password are read from the public community config, so every visitor can read them (same problem as S3, §5 question 1). Assumed acceptable for a dedicated account limited to one folder; needs token auth or a server-side proxy before real communities use private folders.

### Previously listed, no longer tagged in code

These items appeared in the previous version of this list, but their comments are no longer in the code. They're kept here so they aren't lost, since the work is still outstanding:

- Data APIs and Supabase RLS must enforce the same authorization as the route guards (was `authentication-state.service.ts`).
- Should coordinators, reviewers, or operators also be allowed to record? The PRD doesn't define a route-to-role matrix (was `route-permissions.ts`; the roles now live in `authorization-policy.ts`).
- Password reset and OAuth on the login page (was `login-page.ts`). Registration was dropped from this item: coordinators create users.
- Browser clients must only use a Supabase anon/publishable key, and coordinator user administration needs a server-side/Edge Function path with the service-role key (was `StorageAdaptor/src/auth/types.ts`).
- `ConfigService` config was hardcoded (was `config.ts`). **Resolved:** config is now fetched at runtime.

### `supabase/migrations/20261028120100_create_prompt_and_clip_tables.sql`

- ~~**TODO:** add a `review_decision` table.~~ **Resolved:** added, one decision per clip.
- **QUESTION:** is `prompt.external_id` unique within a dataset? Assumed yes.
- ~~**QUESTION:** what was the hosted draft's `prompt.text_id` for?~~ **Resolved:** dropped. `external_id` covers linking prompts to other systems, and nothing else needed grouping.
- **TODO:** index `clip_record (prompt_id)` once Review filters clips by prompt or Admin counts clips per prompt. The Supabase performance advisor lists it, along with other unindexed foreign keys, as INFO. Those others are on columns that are rarely deleted or joined on (prompts are retired, not deleted), so they're deliberately left unindexed.
- ~~**QUESTION:** when are `speaker_prompt` rows written, and how does an invalid clip return its prompt to the pool?~~ **Resolved:** `speaker_prompt` was replaced by `prompt_skip_record`, and availability is derived in `next_prompts` (see §3). Its `previously_recorded` flag supports the "you've recorded this before, re-recording is fine" note.
- **QUESTION:** should reviewers be prevented from reviewing their own clips? Currently allowed.
- **TODO:** allowed skip reasons should come from the community configuration (the Record page collects one free-text reason today).
- **TODO:** coordinator write access to reference data and prompts (uploading and retiring), once Prompt Management is built. Reviewer access to clips and decisions is done.

---

## 5. Top open questions needing a human decision

Ranked by how much they block the Supabase + S3 MVP:

1. **S3 (and WebDAV) credentials are exposed to the browser.** The S3 adaptor runs client-side with
   `access_key_id`/`secret_access_key` read from `community-config.yaml`, which the app
   fetches publicly. Any visitor could read the bucket keys. Before the MVP ships, audio
   uploads need per-user credentials. Options: Supabase Storage's S3-compatible endpoint
   authenticated with the user's session (needs verifying against the current Supabase
   docs), presigned upload URLs from an Edge Function, or short-lived scoped credentials.
   This choice also determines how RLS ties clip objects to `auth.users.id`.
2. **Coordinator provisioning path.** Decided that coordinators create users. Still to
   design: the Edge Function (service-role) flow, what a coordinator enters, and how
   initial passwords or invites reach the speaker.
3. **Role matrix for recording.** Can non-speaker roles record?
4. **Export flow: in-app vs. external (Q6).** Shapes whether `ExportPage` gets built at all.
