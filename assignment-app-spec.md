# Assignment Workflow App — Technical Specification

A local-first web app for working through curriculum assignments. Students pick a
curriculum, browse its assignments, answer them in a split-screen markdown editor
(with LaTeX), and mark them done — all backed by the existing
`state/curriculum.py` state system.

---

## 1. Goals & Non-Goals

### Goals
- Browse the local `state/*.json` curricula and their assignments.
- Open an assignment (its `README.md` prompt) side-by-side with the student's
  `answer.md`.
- Live-edit `answer.md` in markdown with LaTeX math, with a rendered preview.
- Mark assignments "done" (and optionally attach a score) via the existing CLI.
- Render markdown + LaTeX consistently in both the prompt and the preview.

### Non-Goals (v1)
- No auth / multi-user. Single local user.
- No cloud sync. Files stay in `state/`.
- No creation/editing of curricula or assignments in-app (that stays with the AI/CLI).
- No desktop packaging (Tauri/Electron) — run as a local SvelteKit dev server.

---

## 2. Stack

| Concern | Choice | Version |
|---|---|---|
| Framework | SvelteKit (Svelte 5) | `@sveltejs/kit@2.x` |
| Styling | TailwindCSS v4 via Vite plugin | `tailwindcss@4.x`, `@tailwindcss/vite` |
| Markdown render | `marked` + custom math extension | `marked@15.x` |
| LaTeX render | KaTeX (explicit `renderToString`, `throwOnError:false`) | `katex@0.16.x` |
| Front-matter | `gray-matter` | latest |
| Editor | CodeMirror 6 (`@codemirror/lang-markdown`) | latest |
| Split pane | `paneforge` (declarative, Svelte bindings, ARIA separator) | latest |
| File I/O | SvelteKit `+server.ts` / form actions using `node:fs/promises` | — |

### Rationale (from research)
- **`marked` + KaTeX, not mdsvex.** mdsvex is compile-time; we need runtime
  rendering of user-typed markdown.
- **Server-side file I/O is required.** A browser cannot silently read/write
  `state/` paths. SvelteKit already *is* a Node server, so `+server.ts` +
  `node:fs` is the least-complex correct approach.
- **Tailwind v4 is CSS-first.** No `tailwind.config.js`; `@tailwindcss/vite`
  plugin + `@import "tailwindcss"` in `app.css`.
- **Paneforge** over Split.js for keyboard/ARIA resize support and Svelte-native
  bindings.
- **CodeMirror 6** over `<textarea>`/Monaco: best effort/features tradeoff for a
  markdown+LaTeX editor.

---

## 3. Directory Layout

```
/home/debu/gakkou/                  # repo root (existing)
├── state/
│   ├── curriculum.py               # existing CLI — source of truth for mutations
│   ├── <curriculum-id>.json        # curriculum state (read by app)
│   └── workspace/
│       └── <curriculum-id>/
│           └── assignment-<N>/
│               ├── README.md       # prompt/spec (read-only in app)
│               └── answer.md      # student response (app writes this)
└── assignment-app/                 # NEW — the SvelteKit app
    ├── package.json
    ├── vite.config.ts
    ├── svelte.config.js
    └── src/
        ├── app.css
        ├── routes/
        │   ├── +layout.svelte
        │   ├── +page.svelte                    # curriculum list
        │   ├── [curriculum]/
        │   │   └── +page.svelte                # assignment list
        │   └── [curriculum]/[assignment]/
        │       └── +page.svelte                # split editor + preview
        ├── lib/
        │   ├── server/
        │   │   ├── state.ts                    # fs read helpers, path guard
        │   │   └── cli.ts                      # shell out to curriculum.py
        │   └── markdown/
        │       ├── render.ts                   # marked + katex pipeline
        │       └── mathExtension.ts            # $...$ / $$...$$ → KaTeX
        └── components/
            ├── Sidebar.svelte
            ├── SplitEditor.svelte
            ├── MarkdownView.svelte
            └── PreviewToggle.svelte
```

---

## 4. Data Model

### 4.1 Curriculum JSON (read-only for the app)

App consumes the existing `/home/debu/gakkou/state/<id>.json`. Relevant fields:

```jsonc
{
  "id": "math-intro",
  "name": "Intro to Calculus & Linear Algebra",
  "lessons": [ { "id": 1, "title": "...", "status": "completed", ... } ],
  "assignments": [
    {
      "id": 1,
      "title": "Drill 1: Set Notation",
      "spec": "Practice writing sets...",
      "status": "locked | available | in_progress | completed",  // FOUR states
      "trigger_lessons": [1],
      "workspace_path": "/home/debu/gakkou/state/workspace/math-intro/assignment-1",
      "created_at": "2026-09-14T04:37:11+00:00",
      "completed_at": null,
      "score": null                // set by assignment-complete --score (NOT "marks")
    }
  ]
}
```

**Critical invariants:**
- `workspace_path` is **absolute** and authoritative. Never reconstruct it as
  `assignment-<id>` — `cmd_remove_assignment` reindexes ids *and* renames dirs.
- `status` has **four** states; do not collapse `locked`/`available`.
- The score field is `score`, not `marks`.
- `assignments`, `pace`, `history` are all optional keys — guard with `.get(..., [])`.
- The CLI does a full read-modify-write with no locking. The app must **not** write
  the JSON directly; it must go through the CLI to avoid clobbering.

### 4.2 Assignment front-matter (in `README.md`)

The existing READMEs have no front-matter. This spec adds it. The AI/CLI workflow
will be updated (see §9) to emit it, and existing READMEs will be migrated by
prepending this block:

```yaml
---
assignment_id: 1
curriculum_id: math-intro
title: "Drill 1: Set Notation"
status: in_progress        # locked | available | in_progress | completed
trigger_lessons: [1]
score: null                # e.g. "85/100" once graded
created_at: "2026-09-14T04:37:11+00:00"
completed_at: null
---
```

Notes:
- `trigger_lessons` is an **array** (assignments are gated by multiple lessons),
  not a single `lesson_id`.
- Status vocabulary matches the JSON exactly for clean round-tripping.
- `score` mirrors `cmd_assignment_complete --score`.

### 4.3 `answer.md`

One per assignment, colocated with the prompt:

```
<assignment.workspace_path>/answer.md
```

- Created lazily on first save (empty file if absent).
- The only writable artifact in the UI. `README.md` is treated as read-only prompt.

---

## 5. Routing & Server

### 5.1 Routes

```
/                                              → curriculum list (state/*.json)
/[curriculum]                                  → assignment list
/[curriculum]/[assignment]                     → split editor + preview
```

- Reads via `+page.server.ts` `load()` (Node `fs`) — no CORS, single source of truth.
- Mutations via SvelteKit **form actions** (POST), then `invalidateAll()`.

### 5.2 Server helpers

`lib/server/state.ts` — reads only:
- `listCurricula()` → scan `state/*.json`, return `{id, name}`.
- `readCurriculum(id)` → parse JSON.
- `readAssignmentPrompt(curriculumId, assignmentId)` → read `README.md` (raw).
- `readAnswer(...)` → read `answer.md` (or `""` if absent).
- `readAssignmentMarkdown(path)` → read any md file in the sidebar.

`lib/server/cli.ts` — mutations only (shell out to the CLI, never write JSON):
- `startAssignment(id, n)` → `python3 state/curriculum.py assignment-start --id <id> --assignment <n>`
- `completeAssignment(id, n, score?)` → `python3 state/curriculum.py assignment-complete --id <id> --assignment <n> [--score "..."]`
- `writeAnswer(path, body)` → `node:fs/promises` write to `<workspace_path>/answer.md` (this is a *content* file, not state JSON — direct fs write is correct).

### 5.3 Path safety

All fs reads/writes resolve against a whitelisted root (`state/`). Reject any path
containing `..` or resolving outside the root via `path.resolve` + prefix check.
(Defense-in-depth; single-user local tool.)

---

## 6. UI Components

### 6.1 Sidebar (`Sidebar.svelte`)

- `<nav>` landmark; hierarchical tree: curriculum → assignments.
- Shows each assignment's status with a badge/color:
  - `locked` (gray, disabled)
  - `available` (blue)
  - `in_progress` (amber)
  - `completed` (green, "shown out of the way" — collapsed to a "Completed" section)
- Active item highlighted from `$page` store; branch auto-expands.

### 6.2 Split Editor (`SplitEditor.svelte`)

- `paneforge` `<Splitpane>` with two panes:
  - **Left:** assignment prompt (`MarkdownView`, read-only).
  - **Right:** `answer.md` editor + preview.
- Resizable divider persisted to localStorage (`ui.splitRatio`).
- Left pane may nest its own preview toggle (assignment source vs rendered).

### 6.3 Markdown editor

- CodeMirror 6 with `@codemirror/lang-markdown`.
- Debounced autosave (e.g. 800ms) → `writeAnswer`.
- `tab` moves focus out (a11y), not insert.

### 6.4 Preview (`MarkdownView.svelte` + `PreviewToggle.svelte`)

- `MarkdownView` renders a markdown string via `render.ts` into `{@html}`.
- `PreviewToggle` is a `<button aria-pressed>` with keyboard shortcut
  `Ctrl/Cmd+Shift+P`; toggles editor ↔ rendered preview in the right pane.
- Math rendered by KaTeX; raw LaTeX kept in a `sr-only` fallback for screen readers.

### 6.5 Mark as done

- "Mark done" button → form action → `completeAssignment` (CLI) → `invalidateAll()`.
- Optional score input passed as `--score`.
- Guard: `locked` assignments cannot be started/completed (mirror CLI guard).

---

## 7. Markdown + LaTeX Pipeline (`lib/markdown/render.ts`)

1. `gray-matter` strips front-matter (for `README.md`; `answer.md` has none).
2. `marked` parses markdown with a custom extension intercepting:
   - `$$...$$` → display math → `katex.renderToString(tex, {displayMode:true, throwOnError:false})`
   - `$...$` → inline math → `katex.renderToString(tex, {displayMode:false, throwOnError:false})`
3. Single shared `macros: {}` object passed to KaTeX for `\gdef`/persistent macros.
4. `katex/dist/katex.min.css` imported once in `app.css`.

Consistency requirement: the **same** `render.ts` is used for the prompt pane and
the answer preview, so math renders identically on both sides.

---

## 8. Front-matter Marking & Score (AI workflow contract)

- The AI updates `status` and `score` in the assignment's `README.md` front-matter
  AND calls the CLI so the JSON stays in sync (see §9).
- Front-matter is the human-readable, per-file record; the JSON is the machine
  record. The CLI is the bridge for the JSON; the app edits front-matter for the
  markdown record. (To avoid double source-of-truth, the app marks "done" via CLI,
  and the CLI integration in §9 mirrors the change into front-matter.)

---

## 9. Required Changes to Existing Skills/CLI

1. **`curriculum.py`** — when `add-assignment` writes the README, prepend the
   front-matter block (§4.2) instead of a bare `# Title`. Optionally add a helper to
   sync front-matter status/score on `assignment-start`/`assignment-complete`.
2. **`educational-loop` skill** — instruct the agent to include front-matter in
   every assignment README it authors, and to keep `status`/`score` updated there.
3. **`curriculum.py` assignment output** — `assignments` listing should remain
   JSON-driven (authoritative), not read front-matter.

---

## 10. Acceptance Criteria

- [ ] `/` lists all curricula from `state/*.json`.
- [ ] `/[curriculum]` lists assignments with correct four-state badges.
- [ ] `/[curriculum]/[assignment]` shows prompt + editor split; divider resizable & persists.
- [ ] Typing in the editor autosaves to `answer.md`; reopening shows saved content.
- [ ] Preview button renders markdown + LaTeX (inline and display) on both panes.
- [ ] "Mark done" flips status to `completed` (via CLI), hides/relocates the assignment, and writes `score` when provided.
- [ ] `locked` assignments are non-interactive and cannot be marked done.
- [ ] No path traversal possible outside `state/`.
- [ ] Keyboard: divider is focusable + arrow-resizable; preview toggle has `aria-pressed` + `Ctrl/Cmd+Shift+P`.

---

## 11. Resolved Decisions

1. `answer.md` stays **bare markdown** in v1 (no front-matter).
2. The app **surfaces** the curriculum's `pace`/deadline summary (read-only) on the assignment list page.
3. The prompt pane defaults to **rendered** view, with a toggle to raw markdown source.
