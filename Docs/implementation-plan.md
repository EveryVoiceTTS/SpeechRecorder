# Implementation Plan — NRC/HL Recording App

**Status:** Draft for review. No application code has been written yet.

---

## 1. What we're building

A recording web app modeled on Mozilla CommonVoice's UX, but built for **distributed,
community-controlled deployment** instead of centralized infrastructure — so each
community can host their own instance and own their data (data sovereignty), choosing
whatever storage backend fits their means (Google Drive, S3, or nothing at all beyond
local disk). The output is parallel text/audio data for training TTS models on
Indigenous languages.

**Roles:**

- **Speaker/Contributor** — records prompts read aloud, low-friction, may work offline-ish.
- **Reviewer** — listens to clips and marks them valid/invalid.
- **Coordinator** — manages prompt lists, reviews coverage, exports datasets, manages users.
- **Instance Operator** — deploys the app, configures `community-config.yaml` (storage backend, community settings).

**Core flows:**

1. **Recording** — speaker signs in, picks language/dataset filters, is shown one prompt
   at a time, records → plays back → submits or re-records → repeats in batches of 5,
   with a progress indicator and a congratulatory message after each batch.
2. **Prompt upload** — coordinator uploads a CSV/text file via the web UI (or, alternatively,
   an operator pushes prompts via a GitHub-triggered build — two competing options in the PRD, see §4).
3. **Review** — reviewer plays back clips against their source prompt and marks valid/invalid.
4. **Export** — dataset (EveryVoice format for v1) is generated and written to the storage backend,
   either from inside the app or via a documented external process — again two competing
   options in the PRD (see §4).
5. **Administration** — operator configures the storage backend and community identity via
   `community-config.yaml`; coordinator sees a basic usage dashboard.

---

## 2. Technical decisions from the ADR (constraints on the build)

| Area             | Decision                                                                           | Notes                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Framework        | Angular                                                                            | Per `CLAUDE.md`, use current best practices: standalone components (no NgModules), signals for state, `inject()`, `input()`/`output()`, built-in control flow, `OnPush`, lazy-loaded routes.                                                                                                                                                                                         |
| i18n             | Structural support expected, English-only content for now                          | PRD                                                                                                                                                                                                                                                                                                                                                                                  |
| Rendering        | Static SPA, not SSR                                                                | ADR says the UI must be "serverless and easy to deploy." This is reinforced by the existing `Dockerfile`/`compose.yaml`, which build a static `dist/` and serve it via plain nginx — no Node server at runtime.                                                                                                                                                                      |
| Routing          | Not specified explicitly                                                           | Implied by the PRD's distinct panels (Record, Prompt Management, Review, Export, Admin). We'll use lazy-loaded feature routes per `CLAUDE.md` conventions.                                                                                                                                                                                                                           |
| State            | Signals, no state library                                                          | Per `CLAUDE.md`/Angular best practices — `signal`/`computed`, no NgRx or similar.                                                                                                                                                                                                                                                                                                    |
| Styling          | **Angular Material**, SCSS                                                         | Resolved 2026-07-14 — see §4 open question 2. All styled components (buttons, nav/toolbars, cards, form fields, progress indicators) should use Angular Material; custom SCSS is limited to layout and content Material has no equivalent for.                                                                                                                                       |
| Data/persistence | `StorageAdaptor` interface, backend chosen at startup from `community-config.yaml` | Already implemented as a standalone package at `StorageAdaptor/` (not part of this Angular workspace) with `Memory`, `Local`, and `S3` adaptors, plus config parsing (`valibot` + `yaml`). Google Drive is designed for in the ADR but not yet implemented in code. The app DB question (SQLite vs. flat files, for prompts/sessions) is explicitly marked **undecided** in the ADR. |

**Important:** the _actual_ `community-config.yaml` schema implemented in
`StorageAdaptor/src/config.ts` differs from the example shown in the ADR (see §4,
open question 5). The implementation must follow the real schema, not the ADR's example.

---

## 3. Minimal v1 scope

**Build now:**

- App shell with lazy-loaded routes for Record / Prompt Management / Review / Export / Admin
  (only Record fully implemented; the rest can be minimal placeholders so navigation is complete).
- Startup config loading: parse `community-config.yaml` via the existing `StorageAdaptor` config parser.
- Recording flow end-to-end: prompt display → record → stop → playback → submit/re-record → skip
  (with reason) → batch-of-5 progress → next batch.
- Mic capture and a basic level meter via the Web Audio API (see open question 15 on scope of the
  waveform display).
- Client-side clip save through `StorageAdaptor.saveRecording` / `batchSaveRecordings`, using the
  `Memory` or `Local` adaptor (no cloud credentials needed for a first version).
- Prompt queue sourced via `StorageAdaptor.listPrompts` with basic language/dataset filtering
  and randomize toggle.
- Minimal client-side quality check: reject clips under 1 second (the ADR/config already has
  `min_clip_duration_ms`); defer silence/clipping detection (open question 16).
- Keyboard shortcuts: space to record/stop, enter to submit.
- Lightweight speaker identification (name entry, no real session) to attach a `speakerId` to clips,
  since real authentication isn't ready yet (see open question 3).

**Deferring:**

- Real authentication (coordinator/contributor username+password accounts, sessions). The PRD calls
  this out as a v1 requirement, but a dedicated `AuthenticationService` exists in the repo and is
  currently just scaffolding with no defined API — building against it now would mean guessing its
  contract. Flagged as an open question rather than decided unilaterally.
- Review/validation panel (full implementation) — route stub only.
- Coordinator prompt upload via CSV (web UI) and the GitHub-triggered alternative — route stub only;
  seed the queue from static/mock prompt data instead.
- Dataset export (full implementation) — route stub only; the ADR's own author flags uncertainty
  about whether export should even happen inside the app.
- Google Drive storage backend (OAuth setup, credential handling) — use `Memory`/`Local` adaptors instead.
- S3 backend wiring in the UI (adaptor exists, but needs real credentials/config to exercise).
- Full waveform visualization (keep the simpler real-time level meter for v1).
- Usage dashboard — beyond a static placeholder.
- i18n implementation (per PRD, explicitly out of scope for v1).
- NextCloud backend — the ADR section for it is an empty placeholder ("Del to Add").

---

## 4. Open questions (ambiguities, gaps, and contradictions)

1. **App DB is explicitly undecided.** The ADR says "_Decision to make_: do we want to use a
   cloud-storage based Sqlite db or just use flat file db of prompts and a user-based session
   json flat file." This blocks any real design for prompt-queue persistence, per-speaker
   dedupe, and session state. For v1 we'll keep this in-memory/mocked and mark it clearly.

2. ~~**Styling approach is never specified in the ADR**~~ **Resolved 2026-07-14:** Angular Material,
   used throughout for styled components (buttons, nav/toolbars, cards, form fields, progress
   indicators). Custom SCSS is limited to layout and content Material has no equivalent for (e.g.
   the large prompt-display text). The ADR and `CLAUDE.md` were both updated accordingly.

3. **Authentication is a stated v1 requirement (PRD §6.3) but has no defined contract.** There's a
   separate `AuthenticationService/` directory in the repo, but it currently contains no application
   code (just an empty Cloudflare Worker scaffold). `CLAUDE.md`'s scope discipline says not to add
   auth unless the PRD/ADR calls for it — but the PRD does call for it. We're treating this as a
   genuine open question rather than picking a side: do we (a) build a minimal local auth stand-in now,
   (b) wait for `AuthenticationService` to define its API, or (c) treat "registered speaker" sign-in
   as out of scope for this basic first pass?

4. **Where do prompts actually live?** The `StorageAdaptor` interface's own author comment says:
   _"Actually, this shouldn't be in the StorageAdaptor, since the prompts are stored elsewhere...
   will leave as TODO."_ `listPrompts` is optional on the interface. There's no defined home for
   prompt data independent of the clip-storage backend — ties directly into open question 1.

5. **The ADR's example `community-config.yaml` doesn't match the schema actually implemented** in
   `StorageAdaptor/src/config.ts`. For example, the ADR shows a top-level `storage_backend: s3` key
   with a sibling `s3:` block; the real schema instead nests everything under a discriminated
   `backend: { type: "s3", ... }` object, and adds fields the ADR never mentions (`local_backup`,
   `authentication`, `max_clip_duration_ms`, `sampling_rate`). We'll build against the real schema
   and flag the ADR as stale.

6. **Export flow is genuinely undecided in two places.** PRD §5.4 offers two alternative flows
   (in-app export via web UI vs. an operator-driven export through third-party storage tooling)
   without picking one. The ADR's own author adds: _"I'm not sure if we want to be able to export
   the dataset from within the application... We might need to discuss this,"_ and makes
   `exportDataset` optional on the interface.

7. **Export format list is inconsistent across three places.** PRD §6.5 mentions "EveryVoice,
   CommonVoice TSV + audio." The ADR's interface sketch types `ExportFormat` as
   `'everyvoice' | 'json' | 'speech-recorder'`. The actually-implemented `StorageAdaptor/src/types.ts`
   narrows it further to `'everyvoice' | 'json'` only. CommonVoice TSV and `speech-recorder` formats
   exist nowhere in code. For v1 we'll only need `everyvoice`/`json` since export is deferred anyway.

8. **No data model for per-speaker dedupe** (PRD §6.2: "prevent the same prompt from being served
   to the same contributor twice"). This needs session/history tracking that doesn't yet exist
   anywhere (see open questions 1 and 4).

9. **No schema for skip reasons or invalid-clip reasons.** PRD §5.1 step 4 (skip with a <150 char
   reason) and §5.3 (mark invalid with an optional reason) both need a place to store free text, but
   `ClipRecord` in `StorageAdaptor/src/types.ts` only has a generic `notes?: string` field and no
   concept of a "skipped" (unrecorded) prompt record at all.

10. **Two different "5"s that look related but probably aren't.** PRD §6.1 says contributors record
    5 prompts before progressing to the next batch (a UI/session pacing concept). Separately,
    `community-config.yaml`'s `recording.target_clips_per_prompt: 5` sets how many total recordings
    a _prompt_ needs across all speakers (a dataset-completeness concept). The ADR's own author
    flags this exact ambiguity ("Not sure if we should limit \[batchSaveRecordings] to a batch of 5
    like in CommonVoice?"). We're treating these as unrelated knobs unless told otherwise. UPDATE: ignore target_clips_per_prompt entirely. We will not use it for now.

11. **Prompt metadata for coordinator uploads is explicitly tentative.** PRD §5.2 Option A says,
    in the author's own words: "I think we might need some dataset metadata as well, like language
    code, source, domain... for filtering" — not a firm requirement. Deferred anyway (§3), so low
    urgency, but worth flagging since it affects the `Prompt` shape if/when built.

12. ~~**Anonymous vs. registered contributors.**~~ **Resolved 2026-07-14:** anonymous contributors
    are not allowed -- every recording must be attributed to a registered speaker account. The ADR's
    `community-config.yaml` example was corrected to drop `allow_anonymous_contributors` accordingly
    (it never existed in the real parser schema anyway). This sharpens, but doesn't fully resolve,
    open question 3: real sign-in is now unambiguously required, but how/when to build it is still
    open.

13. **No defined route/URL structure** for the role-based panels (Record, Prompt Management,
    Review, Export, Admin). We'll propose one during scaffolding rather than wait on this.

14. **No thresholds given for client-side quality checks** (PRD §6.1: reject clips that are "too
    silent" or "clipped"). Only the minimum duration (1s / `min_clip_duration_ms`) is quantified
    anywhere. Deferred per §3; will need real numbers before implementing.

15. **Waveform display scope is unclear.** PRD §6.1 asks for both a real-time sound-level meter
    _and_ a waveform display of the recorded clip, without saying how much fidelity is expected.
    Proposing the level meter for v1 and deferring the waveform view as the more complex of the two.

16. **How the Angular app is meant to consume `StorageAdaptor` is unstated.** It's a separate
    package (`@speech-recorder/storage-adaptor`, `"private": true"`) with no npm workspace tying it
    to a UI project, and its `ClipRecord.audioData` is already typed as a browser `Blob` (so it's
    clearly meant to run in the browser, not just in Node). We'll need to wire it in via a relative
    path dependency or npm workspace during scaffolding — flagging so the choice is visible, not
    buried in a config file.

---

## 5. Proposed build order

1. **Scaffold** — `ng new` a standalone, zoneless, routing-enabled Angular workspace (SPA output,
   no SSR) alongside `StorageAdaptor/`; wire `StorageAdaptor` in as a dependency (resolving open
   question 16); confirm `ng build` succeeds on the empty shell.
2. **Domain models** — thin Angular-side types that reuse `StorageAdaptor`'s `Prompt`/`ClipRecord`/
   `PromptFilter` where possible, plus whatever app-only shapes are needed for the parts
   `StorageAdaptor` doesn't cover yet (session/queue state, skip reasons) — kept intentionally
   minimal given open questions 1, 4, 8, 9.
3. **Services** — `ConfigService` (loads and parses `community-config.yaml` at startup),
   `StorageAdaptorService` (instantiates `Memory`/`Local` adaptor from config), `AudioRecorderService`
   (mic capture, level metering, stop/playback), `PromptQueueService` (ordering, randomize,
   batch-of-5 pacing).
4. **Features/routes** — build the Record flow fully first (it's the PRD's primary, best-specified
   flow); add minimal placeholder routes for Prompt Management, Review, Export, and Admin so the
   app's navigation is complete without requiring their full implementation.
5. **Layout** — app shell/header/nav; place the language selector top-right and dataset selector
   mid-screen per the ADR's UI placement notes for `PromptFilter`, with randomize/pattern controls
   tucked into a settings area.
6. **Verify** — `ng build` (via the CLI MCP's `run_target`) succeeds; run through the record flow
   manually in a browser (mic permission → record → playback → submit → batch progression → skip);
   spot-check accessibility (focus management, contrast) per the Angular best practices' AXE/WCAG AA
   requirement; confirm `// TODO` / `// QUESTION` / `// FIXME` comments are left wherever this plan's
   open questions surface in code.

---

_Waiting for review before any code is written._
