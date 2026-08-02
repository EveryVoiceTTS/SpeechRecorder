# Status — SpeechRecorderUI (basic first version)

**Date:** 2026-07-14
**Scope:** Angular front end only (`SpeechRecorderUI/`), built per `Docs/implementation-plan.md` and `CLAUDE.md`. Nothing in `StorageAdaptor/` or `AuthenticationService/` was touched.

**Build health:** `ng build` — green (5 routes, each its own lazy chunk). `ng test --watch=false` — 14 spec files, 29 tests, all passing. `ng serve` smoke-tested on port 4300 (`/`, `/record`, `/sentences`, `/admin` all returned HTTP 200 with `<app-root>` rendered), then stopped cleanly.

---

## 1. What's implemented

**Scaffold** — Angular 22 workspace via `ng new` (standalone, zoneless, SCSS, no SSR/static SPA, routing). `angular.json` uses `@angular/build:application`; no `server.ts`.

**Domain models** (`src/app/core/models/`) — `Sentence`/`SentenceFilter`, `ClipRecord`/`SkippedSentence`, `ReviewDecision`/`ReviewStatus`, `RecordingSession`/`DEFAULT_BATCH_SIZE`, `Speaker`/`Role`, `ExportFormat`/`ExportOptions`/`ExportResult`, `CommunityConfig`.

**Core services** (`src/app/core/services/`, all mock/in-memory):
- `ConfigService` — hardcoded `CommunityConfig` (mirrors `StorageAdaptor/mock/community-config-memory.yaml`).
- `SentenceService` — 10 mock sentences; `listSentences()` supports language/dataset/domain/pattern filters, randomize, limit.
- `ClipService` — `saveRecording`/`batchSaveRecordings`/`skipSentence` against in-memory arrays; `seenSentenceIds(speakerId)` for per-speaker dedupe.
- `AudioRecorderService` — wraps `getUserMedia` + `MediaRecorder` + an `AnalyserNode`-based level meter behind signals.

**Record feature** (`src/app/features/record/`) — the one fully-built flow (PRD 5.1): loads a batch of up to 5 unseen sentences, record → stop → playback → submit/re-record, skip-with-reason, minimum-duration quality check, live level meter, `space`/`enter` keyboard shortcuts, batch-complete congratulations screen. Split into `record-page` (container) + `sentence-prompt`, `recording-controls`, `batch-progress` (presentational).

**Placeholder routes** — `SentenceManagementPage`, `ReviewPage`, `ExportPage` (all "Coming soon" + a `TODO`/`QUESTION`), `AdminPage` (reads live `ConfigService` data to show the community name/language, otherwise "Coming soon").

**Routing** — `/record`, `/sentences`, `/review`, `/export`, `/admin`, all lazy-loaded via `loadComponent`; `''` redirects to `/record`.

**App shell / navigation** (`src/app/layout/nav.ts`) — a header (`app-nav`, wraps `<router-outlet />` in `app.html`) showing the active community's name (from `ConfigService`) and `RouterLink`s to all five routes, with `routerLinkActive` styling and `aria-current="page"` on the active link.

**Tests** — one spec per model-backed service/component; mostly "creates successfully" plus a handful of behavior assertions (filtering, dedupe tracking, output emission). Intentionally not exhaustive per `CLAUDE.md` ("don't over-invest").

---

## 2. What was deliberately left basic

- **No real authentication.** Speaker identity is a hardcoded `MOCK_SPEAKER_ID` constant in `record-page.ts`.
- **Sentence Management / Review / Export / Admin have no real functionality** — placeholders only, now reachable via the nav bar but with nothing behind them yet.
- **Everything is in-memory.** Nothing survives a page reload; there's no real backend or `StorageAdaptor` wiring from the Angular app.
- **Only a minimum-duration quality check** — no silence/clipping detection (PRD 6.1 asks for both).
- **No i18n implementation** (explicitly out of scope for v1 per PRD).
- **No CSV/text sentence upload, no GitHub-triggered upload, no dataset export generation, no usage dashboard** beyond the community name/language shown on the Admin placeholder.

---

## 3. Recently resolved

- **Anonymous contributors are not allowed** (decided during the previous pass). Every recording must be attributed to a registered speaker account. `Docs/ADR-001-Storage-Adaptor.md`'s example `community-config.yaml` was corrected to drop the `allow_anonymous_contributors` flag it previously showed (that flag never existed in the real `StorageAdaptor/src/config.ts` parser either). This sharpens open question 3 below — real sign-in is now unambiguously required — without fully resolving it.
- **Styling approach resolved as SCSS** (not the plain-CSS default originally proposed in the plan), per direct correction during scaffolding.
- **App layout and navigation built** (implementation-plan step 4, this pass) — see `src/app/layout/nav.ts`. Its own `TODO`, tracking the missing nav shell, is now gone from the codebase (see the list below).

---

## 4. Consolidated `// TODO` / `// QUESTION` list, by file

### `src/app/core/models/clip.ts`
- **TODO:** enforce the 150-char limit on skip reasons (PRD 5.1 step 4) once the skip UI is built.

### `src/app/core/models/export.ts`
- **QUESTION:** PRD 6.5 also mentions "CommonVoice TSV", but only `everyvoice`/`json` are implemented anywhere in the codebase (`StorageAdaptor/src/types.ts`) — see implementation-plan open question 7.

### `src/app/core/models/sentence.ts`
- **QUESTION:** this mirrors the `Sentence` shape already defined in `StorageAdaptor/src/types.ts`, duplicated here rather than imported because the Angular app doesn't yet depend on the StorageAdaptor package — see implementation-plan open question 16. Once that dependency is wired in, consider importing the shared type instead.

### `src/app/core/models/session.ts`
- **QUESTION:** `DEFAULT_BATCH_SIZE` (the UI session-pacing number) is distinct from `community-config.yaml`'s `recording.targetClipsPerSentence` (how many total recordings a *sentence* needs across all speakers). They share the value 5 in the ADR's example config, which may be coincidence — see implementation-plan open question 10. UPDATE: abandon targetClipsPerSentence

### `src/app/core/models/speaker.ts`
- **TODO:** replace `Speaker` with a real authenticated user once auth is built. Real username/password accounts are a stated PRD requirement (6.3), but `AuthenticationService` has no defined API yet — see implementation-plan open question 3.

### `src/app/core/services/clip.ts`
- **TODO:** `ClipService` only stores data in memory (lost on page reload) and never talks to a real backend. A real implementation would call through to a `StorageAdaptor` instance (`saveRecording`/`batchSaveRecordings`) — this is where that would plug in. See implementation-plan open question 16 for why that dependency isn't wired up yet.
- **QUESTION:** `seenSentenceIds()` only covers the current in-memory session, not a speaker's full history across visits — real dedupe needs persistence that doesn't exist yet. See implementation-plan open questions 1 and 8.

### `src/app/core/services/config.ts`
- **TODO:** `ConfigService`'s config is hardcoded (mirroring `StorageAdaptor/mock/community-config-memory.yaml`) rather than loaded from a real `community-config.yaml`. A real implementation would fetch the file at startup and parse it with the same schema as `StorageAdaptor/src/config.ts` — this is where that would plug in.

### `src/app/core/services/sentence.ts`
- **TODO:** replace the 10 hardcoded mock sentences with a real data source. The ADR's own `listSentences` comment on the StorageAdaptor interface questions whether sentences even belong behind the storage adaptor — see implementation-plan open question 4.

### `src/app/features/admin/admin-page.ts`
- **TODO:** usage stats (clips recorded today, total clips, sentences complete) — PRD 6.6.

### `src/app/features/export/export-page.ts`
- **QUESTION:** whether export should happen inside the app at all is still unresolved — see implementation-plan open question 6.

### `src/app/features/record/record-page.ts`
- **TODO:** replace `MOCK_SPEAKER_ID` with the authenticated user's speakerId/display name once real sign-in exists (PRD 6.3). `AuthenticationService` has no defined API yet — see implementation-plan open question 3.
- **TODO:** `loadBatch()` filters out already-seen sentences client-side, which only works because storage is in-memory for now. A real backend should accept an `excludeSentenceIds`-style filter instead. See implementation-plan open questions 1 and 8.

### `src/app/features/review/review-page.ts`
- **TODO:** audio playback + waveform, single-click valid/invalid, filters by sentence/contributor/status/date (PRD 5.3, 6.4).

### `src/app/features/sentence-management/sentence-management-page.ts`
- **TODO:** CSV/text upload with language/dataset/domain metadata (PRD 5.2, 6.2).

---

## 5. Top open questions needing a human decision

Ranked by how much they block further work:

1. **StorageAdaptor wiring (implementation-plan Q16).** The Angular app currently duplicates types and uses mock services instead of depending on the already-implemented `StorageAdaptor` package. Someone needs to decide how that dependency gets wired (npm workspace? `file:` dependency? published package?) before any service can talk to a real backend.
2. **App DB / persistence strategy (Q1).** Still explicitly "decision to make" in the ADR itself. Blocks real per-speaker sentence dedupe, session durability across reloads, and where `ClipService`/`SentenceService` ultimately read/write.
3. **Authentication approach and timeline (Q3).** Sharpened in the previous pass — anonymous contributors are now explicitly disallowed, so real sign-in is mandatory, not optional. But `AuthenticationService` still has no defined API, so it's unclear whether to build a lightweight stand-in now or wait.
4. **Where sentence data lives (Q4).** The StorageAdaptor interface's own author doubts sentences belong behind the storage adaptor at all. Needs a decision before `SentenceService` can move off mock data.
5. **Export flow: in-app vs. external (Q6).** PRD offers two competing flows and the ADR author is explicitly unsure. Currently just a placeholder route either way, but the decision shapes whether `ExportPage` gets built at all.
