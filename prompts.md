# Claude Code prompts — Angular first build

Run these **in order**, in a Claude Code session opened at the repo root. Review
the output of each stage before starting the next — especially Stage 1. Commit
after each successful stage so you can roll back cleanly. All of these assume the
`CLAUDE.md` in the repo root, the `angular-cli` MCP server, and the Angular skills
are in place.

Tip: let Claude plan before it acts on Stage 1, and don't be shy about editing
`Docs/implementation-plan.md` by hand before moving on — everything downstream
reads from it.

---

## Stage 1 — Read & plan (no application code yet)

```
Read the Product Requirements Document and the Architecture Decision Record in the Docs/ folder. Do NOT write any application code yet — this is a planning pass.

Produce the following and write it to Docs/implementation-plan.md:
1. A short summary, in your own words, of what the app is and its core features and user flows (from the PRD).
2. The key technical decisions from the ADR that constrain the build: framework/version, routing, rendering (SSR/SPA), state approach, styling, and data/persistence.
3. The minimal set of features for a basic first version, and an explicit list of what you're deferring for now.
4. Every ambiguity, gap, or contradiction you found in the docs, as a list of open questions.
5. A proposed build order (scaffold → domain models → services → features/routes → layout → verify).

Use the angular-cli MCP's get_best_practices and search_documentation as needed. When done, stop and wait for me to review the plan before building anything.
```

---

## Stage 2 — Scaffold the project

```
Using the angular-new-app skill and the angular-cli MCP server, scaffold a new Angular application in this repo, following Docs/implementation-plan.md and the ADR for the routing, rendering, and styling decisions.

Generate the project with the CLI rather than hand-writing config. After scaffolding:
- Run the build via the MCP run_target to confirm it compiles.
- Give me a short tour of the generated structure and confirm it matches the ADR's decisions.

Do NOT implement any features yet — just get a clean, building skeleton. Stop when the build is green.
```

---

## Stage 3 — Implement, one slice at a time

Run this as a whole (it pauses between steps), or adapt the single-feature
variant below to target one route at a time.

```
Implement the app per Docs/implementation-plan.md, following CLAUDE.md. Work in this order and PAUSE after each step so I can review before you continue:

1. Domain models / types described in the PRD.
2. Data services — use simple in-memory or mock data unless the ADR specifies a backend; mark with a // TODO where a real API would plug in.
3. Features, ONE route/view at a time — build the component(s), wire routing, keep each component small and readable.
4. A basic app layout and navigation that ties the routes together.

Before writing components, call get_best_practices and use the angular-developer skill. Leave // TODO, // QUESTION, and // FIXME comments (per CLAUDE.md) wherever the spec is thin or you took a shortcut. Prioritize legibility over completeness. After each step, run the relevant build/test target via the MCP to confirm it still compiles.
```

**Single-feature variant** (repeat per feature):

```
Implement only the "<FEATURE NAME>" feature from Docs/implementation-plan.md, following CLAUDE.md. Build the component(s) and wire the route, keep it small and readable, use mock data with a // TODO where a real API would go, and leave // QUESTION comments for anything ambiguous in the PRD. Call get_best_practices first, and run the build via the MCP when done. Don't touch other features.
```

---

## Stage 4 — Verify, document, surface open questions

```
Do a final pass on this basic version — no new features.

1. Run the full build and any tests via the MCP run_target, and fix anything that doesn't compile.
2. Start the dev server via devserver.start to confirm the app runs, then stop it with devserver.stop.
3. Write Docs/status.md containing: what's implemented, what was deliberately left basic, and a consolidated list of every open // QUESTION and // TODO in the codebase (grouped by file) so we can triage them as a team.

Report back with a summary of the state of the build and the top open questions that need a human decision.
```

---

## Notes on tuning

- If the app is small, Stages 2 and 3 can be merged into one prompt. If it's larger, split Stage 3 further and lean on the single-feature variant.
- If you'd rather Claude not run anything that modifies files during planning, you can start the MCP server in read-only mode for the Stage 1 session (`--read-only`).
- Keep `Docs/implementation-plan.md` and `Docs/status.md` in version control — they become the running record of intent vs. reality for the team.
