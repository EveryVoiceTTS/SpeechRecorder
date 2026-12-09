# CLAUDE.md

## What this repository is

This repo will hold a web application built with Angular in SpeechRecorderUI. The authoritative
specifications live in the `internal_documentation/` folder:

- **Product Requirements Document (PRD)** — what to build and why (features, user flows, scope).
- **Architecture Decision Record (ADR)** — the technical decisions to honor (framework choices, routing, rendering, state, styling, data/persistence).

Treat these two documents as the **source of truth**. When code and the docs
disagree, the docs win. When the docs are silent or ambiguous, leave a comment
(see "Leaving questions and gaps" below) rather than inventing behavior.

## Current goal

Build a **basic, legible first version** of the app described in the PRD — a
starting point for further development, not a finished product. Optimize for
code a new team member can read and follow. Being incomplete is fine; being
confusing is not.

## Tooling — use these

**Angular CLI MCP server (`angular-cli`):**

- Call `get_best_practices` _before_ writing Angular code, and follow what it returns.
- Use `search_documentation` for any API you're unsure of, instead of guessing.
- Use `list_projects` to understand the workspace layout.
- Use `run_target` to run builds/tests and confirm your work actually compiles.
- Prefer scaffolding via the CLI over hand-writing boilerplate.

**Angular skills:**

- Use `angular-new-app` when creating the project.
- Use `angular-developer` for components, services, and architectural guidance.

## Conventions

Follow whatever `get_best_practices` returns — it is the authority. As of Angular
v22 that means, in short: standalone components (no NgModules), signals for state
(`signal`, `computed`, `resource`), built-in control flow (`@if`, `@for`,
`@switch`, `@defer`), `inject()` over constructor injection, `input()`/`output()`
functions, typed reactive forms, `OnPush` / zoneless-ready change detection, and
lazy-loaded routes. If best practices and this list ever conflict, best practices win.

## Code style — legibility first

- Small, single-purpose components and services with clear, descriptive names.
- Clarity over cleverness, and clarity over feature-completeness.
- Short functions; avoid premature abstraction and indirection.
- Follow the styling approach specified in the ADR; don't introduce a new one.
- **Use Angular Material for styled components throughout** (buttons, nav bars/toolbars,
  cards, form fields, progress indicators, and similar chrome) per the ADR. Reach for a
  Material component before hand-rolling one. Keep custom SCSS to layout (spacing, sizing)
  and content Material has no equivalent for; if a custom color is still needed, use the
  theme's `var(--mat-sys-*)` tokens rather than hardcoding one.

## Leaving questions and gaps — encouraged

This is a starting point, so surface uncertainty instead of hiding it. Use these
comment tags consistently so we can grep for them later:

- `// TODO:` — known follow-up work, or something intentionally left basic.
- `// QUESTION:` — the PRD/ADR is ambiguous or silent; state what you assumed and what needs a human decision.
- `// FIXME:` — a known rough edge or shortcut taken for now.

Don't block on ambiguity — make the most reasonable simple choice, mark it, and move on.

## Keeping internal_documentation/status.md current

`internal_documentation/status.md` is the team's triage log for this build. After implementing any
feature or fixing any bug, update it in the same change:

- Move the relevant item into "what's implemented" (or add it if new), and trim
  "what was deliberately left basic" to match.
- Re-sync the consolidated `// TODO` / `// QUESTION` list with the codebase —
  add new ones, and when a change resolves one, mark it resolved (with a short
  note of what was decided and why) rather than silently deleting it.
- Update the build-health line if the build/test/lint results changed.

An outdated status doc is worse than none, since it actively misleads whoever
reads it next — treat this update as part of finishing the task, not a
follow-up.

## Scope discipline — don't gold-plate

- Don't add complex state libraries, services, or infra unless the PRD/ADR calls for it. What
  already exists is part of the design: Supabase sign-in, the container build (`Dockerfile`,
  `compose.yaml`), and the GitHub Actions workflows (`test.yml`, `supabase-tests.yml`, and
  `docs.yml` for the docs site). Keep the workflows passing and extend them when adding
  tests; ask before adding a new workflow or service.
- Don't build features that aren't described in the PRD.
- Basic tests are welcome, but don't over-invest — `// TODO: expand tests` is acceptable.
- Verify the app builds (`run_target` → build) before considering a task done.
