# Gakkou — Developer Guide

Gakkou is a local-first learning platform: a barebones SvelteKit **core shell** that
hosts add-on **apps**, with a **practice / mastery** subsystem layered on top of the
curriculum state.

## What's here

| Directory | What it is |
|---|---|
| `gakkou-core/` | The core SvelteKit shell (app registry + shared plumbing + practice routes) |
| `apps/` | Add-on apps (each a manifest + SvelteKit route tree) |
| `practice/` | Practice modules (`modules.json`) + question types (`module.js` + optional `.svelte`) |
| `state/` | Source of truth: `curriculum.py` CLI + curriculum JSON + workspace files |
| `docs/` | This guide + how-to docs + the [course sharing plan](course-sharing.md) |
| `app-system-spec.md` | The full technical specification |

## The two extension points

1. **Apps** — full SvelteKit route trees mounted under `/app/<id>`. See
   [`docs/creating-an-app.md`](creating-an-app.md).
2. **Practice question types** — sandboxed `generate`/`mark` modules. See
   [`docs/creating-a-practice-question-type.md`](creating-a-practice-question-type.md).

## Architecture at a glance

```
gakkou-core (SvelteKit)
 ├─ /                     app launcher (or default app)
 ├─ /app/<id>/...         mounted app route trees (symlinked from apps/<id>/src/routes)
 └─ /curriculum/<id>/practice/...   practice modules + sessions (core-owned)

apps/<id>/
 ├─ manifest.json         declares id, name, entry.routes, default
 └─ src/routes/           mounted into core by scripts/sync-apps.mjs

practice/
 ├─ question-types/<type-id>/{manifest.json, module.js, [component.svelte]}
 └─ <curriculum-id>/modules.json

state/
 ├─ curriculum.py         single writer (also: practice-record, practice-reset)
 ├─ <id>.json             curriculum state
 └─ <id>.practice.json    mastery state (CLI-written)
```

## Key invariants

- **The CLI is the single writer.** Apps/UI never write `state/*.json` directly;
  they shell out to `curriculum.py` via `$lib/server/cli`.
- **Apps import from `$lib`, not from each other or from `gakkou-core/src`.** Use
  the specific subpath (`$lib/markdown/render`, `$lib/server/state`) — avoid the
  top-level `$lib` barrel in client code, since it re-exports server-only modules.
- **Question `generate` is seeded, `mark` is pure.** Only `generate`/`mark` run in
  the `node:vm` sandbox; custom Svelte components are trusted client code.
- **Mastery = consecutive perfect runs.** No decay (v1).

## Running

```bash
cd gakkou-core
npm install
npm run dev          # runs scripts/sync-apps.mjs first, then vite
npm run check        # svelte-check (also syncs apps)
npm run test:e2e     # Playwright (isolated fixture state)
```

## Environment variables

| Var | Purpose | Default |
|---|---|---|
| `GAKKOU_APPS_ROOT` | where `apps/` lives | `<cwd>/../apps` |
| `GAKKOU_PRACTICE_ROOT` | where `practice/` lives | `<cwd>/../practice` |
| `CURRICULUM_STATE_ROOT` | where `curriculum.py` + JSON live | `<cwd>/../state` |

These are overridable (used by the e2e tests to point at an isolated fixture).

## Curriculum state (for reference)

- Curricula are managed by `state/curriculum.py` (`init`, `start`, `complete`,
  `add-assignment`, `assignment-start`, `assignment-complete`, `practice-record`,
  `practice-status`, `practice-reset`, ...).
- The `educational-loop` skill drives the teaching side; assignments and practice
  modules are authored by the AI in `state/workspace/` and `practice/`.
