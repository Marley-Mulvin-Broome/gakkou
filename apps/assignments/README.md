# Assignments

The default gakkou app: work through curriculum assignments.

- Curricula list with lesson/assignment progress bars.
- Assignment list with four-state badges (`locked`, `available`, `in_progress`, `completed`).
- Split-pane editor (CodeMirror) with markdown + LaTeX preview.
- `answer.md` autosave and "mark done" via the shared `curriculum.py` CLI.

## Layout

```
apps/assignments/
├── manifest.json       # app manifest (id "assignments", default: true)
└── src/
    ├── routes/         # SvelteKit route tree, mounted by core at /app/assignments
    ├── components/     # Sidebar, SplitEditor, MarkdownView, PreviewToggle
    └── lib/            # $lib shims re-exporting gakkou-core's shared modules
```

## Shared modules

This app imports `$lib/server/state`, `$lib/server/cli`, and `$lib/markdown/render`.
These are thin shims under `src/lib/` that re-export from `gakkou-core/src/lib`,
so the assignment service shares one implementation with the core (and any future
apps). The core also provides global Tailwind styles; no local `app.css` is needed.
