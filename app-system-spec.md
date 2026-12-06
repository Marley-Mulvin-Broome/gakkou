# Gakkou Core + App System — Technical Specification

A local-first SvelteKit shell ("gakkou core") that hosts add-on "apps", with the
existing assignment service migrated in as the default app, and a new practice /
mastery subsystem (Khan-Academy-style) layered on top of the curriculum state.

---

## 1. Goals & Non-Goals

### Goals
- A **barebones core shell** (`gakkou-core`) that discovers, registers, and mounts
  "apps" from an `apps/` directory, each described by a manifest.
- **Migration of the assignment service** (`assignment-app`) into a default app,
  preserving its existing behaviour (curricula list → assignment list → split editor,
  markdown + LaTeX, front-matter, CLI-backed state).
- A **practice module system** that attaches to curricula and tracks per-module
  **mastery** (Khan-Academy style), driven by dynamic questions with custom
  generate + mark logic.
- **Custom question types**: arbitrary generation/marking logic, sandboxed, with a
  typed UI descriptor so untrusted question modules cannot inject arbitrary UI.
- Everything is an add-on app; the core itself contains no domain logic beyond app
  registration and shared UI plumbing.

### Non-Goals (v1)
- No auth / multi-user (single local user, as before).
- No cloud sync. All state lives in `state/`.
- No in-app authoring of curricula/assignments/practice modules (that stays with the
  AI/CLI).
- No desktop packaging. Run as a local SvelteKit dev server (or built output).
- No adversarial sandbox guarantees (see §7) — question modules are trusted-ish
  single-user content; sandboxing is for isolation/hang-prevention, not hostile code.

---

## 2. Stack

Same foundation as `assignment-app`, plus a sandbox primitive:

| Concern | Choice |
|---|---|
| Framework | SvelteKit (Svelte 5), `@sveltejs/kit@2.x` |
| Styling | TailwindCSS v4 via Vite plugin |
| Markdown + LaTeX | `marked` + KaTeX (reuse `render.ts` / `mathExtension.ts` from assignment-app) |
| Editor | CodeMirror 6 (`@codemirror/lang-markdown`) |
| Split pane | `paneforge` |
| Front-matter | `gray-matter` |
| File I/O | SvelteKit `+server.ts` / form actions via `node:fs/promises` |
| Sandbox | `node:vm` inside a `worker_threads` worker, with a hard timeout, no Node globals, and a small allowlisted host API. Upgrade path: `isolated-vm`. |

---

## 3. Directory Layout

```
/home/debu/gakkou/
├── state/                       # existing source of truth (curriculum.py + JSON)
│   ├── curriculum.py
│   ├── <curriculum>.json
│   └── workspace/<curriculum>/assignment-<N>/{README.md, answer.md}
│
├── gakkou-core/                 # NEW — the core shell (SvelteKit)
│   ├── package.json
│   ├── svelte.config.js
│   ├── vite.config.ts
│   └── src/
│       ├── app.css
│       ├── lib/
│       │   ├── apps/            # app registry (discovery + manifest types)
│       │   │   ├── registry.ts
│       │   │   └── manifest.ts
│       │   ├── server/
│       │   │   ├── state.ts     # (copied from assignment-app; shared read helpers)
│       │   │   └── cli.ts       # (copied; CLI shell-out)
│       │   ├── practice/
│       │   │   ├── questionTypes.ts  # QuestionType contract types
│       │   │   └── sandbox.ts        # worker_threads + node:vm runner
│       │   └── markdown/        # (copied) render.ts + mathExtension.ts
│       ├── routes/
│       │   ├── +layout.svelte   # app shell: top nav of registered apps
│       │   ├── +page.svelte     # landing: list of apps
│       │   └── app/             # mounted apps namespace (see §6)
│       └── components/
│           ├── AppNav.svelte
│           └── QuestionUI.svelte   # renders a question's UI descriptor
│
├── apps/                        # NEW — add-on apps (each a directory)
│   └── assignments/             # the migrated assignment service (default app)
│       ├── manifest.json
│       └── src/                 # its SvelteKit routes + libs (relocated)
│
└── practice/                    # NEW — practice modules + question types
    ├── <curriculum-id>/
    │   └── modules.json         # module definitions (see §5.1)
    └── question-types/          # sandboxed question type modules
        ├── <type-id>/
        │   ├── manifest.json
        │   └── module.js        # generate() + mark() (see §5.3)
```

---

## 4. App Manifest & Registration

### 4.1 Manifest schema

Each app directory contains `manifest.json`:

```jsonc
{
  "id": "assignments",            // kebab-case, unique
  "name": "Assignments",
  "version": "0.1.0",
  "icon": "📝",                    // or an emoji/name; no binary assets in v1
  "default": true,                // only one app is default (assignments)
  "entry": {
    "routes": "src/routes",       // SvelteKit route tree to mount under /app/<id>
    "lib": "src/lib"              // optional shared modules
  },
  "description": "Work through curriculum assignments."
}
```

### 4.2 Discovery & mounting

- `registry.ts` scans `apps/*/manifest.json` at startup (build/dev time via a
  server module, re-read on server restart; not hot at runtime in v1).
- Each app's route tree is mounted under `/app/<id>/...`.
- The core `+layout.svelte` renders a top-level nav listing registered apps;
  `/` shows an app launcher; `/app/<id>` delegates into the app.
- A **default** app is routed at `/` (so the assignments app is the landing
  experience, preserving current behaviour).

### 4.3 App contract

An app is a self-contained SvelteKit route tree. The core provides:
- shared `lib/markdown` (render + KaTeX),
- shared `lib/server/state.ts` + `cli.ts` (curriculum read/write),
- a `useApp` helper exposing the app id / base path.

Apps must not import from `gakkou-core/src` beyond the provided `$lib` exports and
must not write `state/*.json` directly (CLI only, per existing invariant).

---

## 5. Practice Modules & Mastery

### 5.1 Module definition

`practice/<curriculum-id>/modules.json`:

```jsonc
{
  "curriculum_id": "math1231-calculus",
  "modules": [
    {
      "id": "chain-rule",
      "title": "Chain Rule Drill",
      "order": 1,
      "questionTypes": ["random-derivative"],   // refs in practice/question-types
      "masteryThreshold": 3,                     // N consecutive perfect runs (default 3)
      "questionsPerRun": 5                       // questions per practice session
    }
  ]
}
```

Modules are standalone (§decision): they reference a curriculum but are not
one-to-one with lessons. Mastery is tracked per module, not per lesson.

### 5.2 Mastery model & state

Mastery state is a **new per-curriculum file**: `state/<curriculum-id>.practice.json`.

```jsonc
{
  "curriculum_id": "math1231-calculus",
  "modules": {
    "chain-rule": {
      "status": "mastered",      // mastered | practicing | not_started
      "streak": 2,               // current consecutive perfect runs
      "bestStreak": 3,
      "attempts": 7,
      "history": [
        { "ts": "2026-09-23T...", "score": "5/5", "questionType": "random-derivative" }
      ]
    }
  }
}
```

**Mastery rule (v1):** a module is `mastered` once the user completes
`masteryThreshold` **consecutive** runs at full marks. Any imperfect run resets the
streak to 0. `bestStreak` is retained for display. (Khan-style: mastery is about
sustained correctness, not one lucky run.)

Mutations go through `curriculum.py` (extended with `practice-*` subcommands) so the
CLI remains the single writer; the app never writes JSON directly.

### 5.3 Question type contract (the sandboxed module)

Each question type is a directory under `practice/question-types/<type-id>/` with a
`manifest.json` and a `module.js`. The module runs in a sandbox and exposes a small
typed interface.

```jsonc
// manifest.json
{
  "id": "random-derivative",
  "name": "Random Derivative",
  "ui": "expression",           // which QuestionUI widget renders the input (see §5.4)
  "version": "0.1.0"
}
```

```js
// module.js — runs sandboxed; no Node globals, no import/require beyond allowlist
export function generate(rng, state) {
  // returns { prompt, seed }
  //  prompt: markdown+LaTeX string of the question
  //  seed: opaque string used to regenerate the same question for marking
  //  rng:   seeded deterministic PRNG
  //  state: per-run, JSON-plain, mutable scratch object; mutate it (do not
  //         reassign) to remember what this type has produced earlier in the
  //         run. Resets to {} each run. `mark` never receives it.
}

export function mark(seed, answer) {
  // returns { correct: boolean, solution?: string, maxMarks: number, marks: number }
  //  marks the user's answer deterministically against the seed
}
```

**Determinism:** `generate(rng, state)` uses a provided seeded RNG; `mark(seed, answer)`
must be a pure function of `(seed, answer)` so a session can be regenerated and
re-marked without storing answers server-side. Per-run memory lives in `state`
(threaded by the server into the next draw of the same type); anything `mark`
needs must be packed into the returned `seed`.

**Inputs to `mark`:** `answer` is a plain serialisable value whose shape matches the
module's declared `ui` type (e.g. a string for `expression`, an index for
`multiple-choice`).

### 5.4 Question UI descriptor (safe rendering)

Modules that want the standard, template-driven experience emit **data only** and
declare a `ui` kind. The core renders the input widget from a finite, typed set:

| `ui` kind | Rendered widget | `answer` shape |
|---|---|---|
| `expression` | KaTeX-rendered prompt + free-text math input | `string` |
| `multiple-choice` | list of rendered options, one selectable | `number` (index) |
| `numeric` | number input | `number` |
| `boolean` | true/false | `boolean` |
| `markdown-answer` | CodeMirror editor (for free/long-form) | `string` |

v1 ships these five. New kinds require adding a `QuestionUI` branch in core.

### 5.5 Custom Svelte components (trusted escape hatch)

A module may supply its **own Svelte component** instead of using a template `ui`
kind, for richer UX (e.g. live KaTeX preview of the answer as the user types).

- **Trust model:** the custom component is *compiled at build time and runs
  client-side as trusted app code* (like any plugin UI). Only `generate`/`mark` run
  in the server-side `node:vm` sandbox. This is an explicit, deliberate split:
  sandboxing protects the *server* from arbitrary marking logic; custom components
  are trusted author code and are not sandboxed.

- **Scope:** a module chooses one of two mount points via its manifest:
  - `input` — the component replaces only the **answer-input area** (the prompt is
    still rendered by the core from the question data). This is the common case
    (e.g. a live-preview answer field).
  - `full` — the component replaces the **entire question card**, including
    rendering the prompt itself. Used when the prompt needs bespoke presentation.

- **Contract:** the component is mounted with a typed prop contract, and reports its
  answer up through a callback / binding:
  ```ts
  // input-scope component
  { answer: unknown, onAnswer(a: unknown): void, prompt?: string }
  // full-scope component
  { question: { prompt: string; seed: string }, onAnswer(a: unknown): void }
  ```
  The answer the component emits is the same serialisable shape consumed by `mark`.

- **Discovery:** components are auto-discovered via `import.meta.glob` under
  `practice/question-types/**` (e.g. `module.component.svelte` or a manifest-declared
  path). Adding or editing a component requires a dev-server restart / rebuild — no
  hot component registration in v1.

- **Fallback:** if a module declares a component but it is not present (or fails to
  load), the core falls back to the declared `ui` kind; if neither is available, the
  module is reported as misconfigured.

### 5.6 Module manifest (updated)

```jsonc
{
  "id": "random-derivative",
  "name": "Random Derivative",
  "version": "0.1.0",
  "ui": "expression",            // template fallback (required)
  "component": {                // optional custom component
    "path": "component.svelte", // relative to the question-type dir
    "scope": "input"            // "input" | "full"
  }
}
```

---

## 6. Routing & Server

```
/                              → app launcher (or default app if one is `default`)
/app/<appId>/...               → mounted app route tree
/app/assignments/              → migrated assignment service (default)
/app/assignments/[curriculum]/[assignment]/...
```

Practice routes live in the core (not an app) since practice is core-level, but are
registered/rendered through the same shell:

```
/curriculum/[curriculum]/practice            → module list with mastery badges
/curriculum/[curriculum]/practice/[module]   → a practice session (generate → answer → mark → repeat)
```

### Server helpers
- `lib/apps/registry.ts` — discover/validate manifests; expose mounted apps.
- `lib/server/state.ts` / `cli.ts` — shared with apps (unchanged from assignment-app).
- `lib/practice/sandbox.ts` — `worker_threads` pool; run `module.js` via `node:vm`
  with `{ timeout }`, no `require`, a frozen allowlist (`Math`, `JSON`, etc.), and a
  seeded `rng` passed into `generate`.
- `lib/practice/loader.ts` — load module + manifest, call `generate`/`mark`.
- CLI: `curriculum.py practice-start|practice-record|practice-status` write
  `state/<id>.practice.json`; app uses these (never direct fs).

---

## 7. Sandboxing

- Each `module.js` is evaluated in a `node:vm` context inside a dedicated
  `worker_threads` worker.
- Hard wall-clock timeout (default 1s) to prevent hangs (infinite loops).
- No access to `process`, `require`, `Buffer`, `globalThis` mutation surface;
  injected globals are frozen.
- `generate` receives a deterministic PRNG (seeded per session); `mark` is pure.
- v1 treats authors as trusted-ish (single local user installing their own question
  packs). `isolated-vm` is the documented upgrade path if third-party packs become a
  concern.

---

## 8. Assignment service migration (default app)

The existing `assignment-app` is relocated into `apps/assignments/` with:
- a `manifest.json` (id `assignments`, `default: true`),
- its `src/routes` moved under `apps/assignments/src/routes` and mounted at
  `/app/assignments`,
- its `lib/server` and `lib/markdown` replaced by imports of the core's shared
  `$lib` modules (or moved to core and re-exported),
- behaviour preserved: curricula list, four-state assignment badges, split editor,
  markdown+LaTeX preview, `answer.md` autosave, "mark done" via CLI.

No functional change to assignment semantics in v1.

---

## 9. Required Changes to Existing Skills/CLI

1. **`curriculum.py`** — add `practice-*` subcommands and a `state/<id>.practice.json`
   schema; keep the existing "no direct JSON writes from the app" invariant.
2. **`educational-loop` skill** — extend to author practice modules
   (`modules.json`) and question types (`manifest.json` + `module.js`), and to track
   mastery through the new `practice-*` state.
3. **`assignment-app-spec.md`** — superseded as a standalone app spec; its content is
   preserved under the migrated `apps/assignments` app (reference remains valid).

---

## 10. Acceptance Criteria

- [ ] Core shell lists and navigates registered apps; `/` lands on the default app.
- [ ] `apps/assignments` behaves identically to the old assignment-app (all prior
      acceptance criteria still pass).
- [ ] A new app can be added by dropping a directory + `manifest.json` into `apps/`
      with no core code changes.
- [ ] `practice/<curriculum>/modules.json` modules appear in the UI with mastery
      badges (`not_started` / `practicing` / `mastered`).
- [ ] A practice session generates questions via the sandboxed module, renders the
      declared UI widget, marks answers deterministically, and records results.
- [ ] Mastery flips to `mastered` only after `masteryThreshold` consecutive perfect
      runs; an imperfect run resets the streak.
- [ ] Question modules cannot hang the server (timeout) or access Node APIs
      (sandboxed); they cannot inject arbitrary UI (descriptor-only rendering).
- [ ] `state/<curriculum>.practice.json` is the sole mastery record, written via CLI.
- [ ] No path traversal outside `state/`; keyboard/a11y parity with assignment-app.

---

## 11. Resolved Decisions

1. **Question logic** = sandboxed JS/TS modules (`generate`/`mark`), worker + `node:vm`.
2. **Practice modules** = standalone, referencing curricula; mastery per module.
3. **App registration** = `apps/` directory + `manifest.json`, auto-discovered.
4. **Mastery storage** = new `state/<curriculum>.practice.json`, CLI-written.
5. **Question UI** = typed descriptor rendered by core (not arbitrary components).
6. **Mastery** = `masteryThreshold` consecutive perfect runs (default 3).

## 12. Resolved Decisions (post-spec Q&A)

1. **Practice ↔ assignment coupling:** read-only and decoupled in v1. Practice
   modules reference a curriculum but neither gate nor are gated by assignments.
2. **Mastery decay:** none in v1. Once `mastered`, stays mastered until explicitly
   reset. Streak-only.
3. **Solution depth:** `mark()` returns a single `solution` string (plus
   `correct`/`marks`/`maxMarks`). No hints or step-by-step worked solutions in v1.
4. **Custom components — scope:** both mount points supported (`input`-only and
   `full` question card), selected per-module via the manifest.
5. **Custom components — trust:** components are trusted build-time client code;
   only `generate`/`mark` are sandboxed server-side. No component sandboxing in v1.
6. **Custom components — discovery:** `import.meta.glob` auto-discovery under
   `practice/question-types/**`; requires dev-server restart/rebuild on change.
