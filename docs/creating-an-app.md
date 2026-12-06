# Creating an App

Gakkou apps are self-contained SvelteKit route trees that plug into the
`gakkou-core` shell. This guide walks through adding a new app.

## Overview

- Apps live in `/home/debu/gakkou/apps/<app-id>/`.
- Each app has a `manifest.json` describing itself.
- The core discovers apps at startup and mounts each app's route tree under
  `/app/<app-id>/...` by symlinking it into `gakkou-core/src/routes/app/<app-id>/`.
- Apps import shared plumbing (markdown/KaTeX, curriculum state, CLI) from the
  core's `$lib`.

## Directory structure

```
apps/
└── my-app/                  # your app (directory name == app id)
    ├── manifest.json        # required
    └── src/
        └── routes/          # SvelteKit route tree (mounted at /app/my-app)
            ├── +page.svelte
            └── ...          # any nested routes, +page.server.ts, +layout, etc.
```

## 1. Write the manifest

Create `apps/my-app/manifest.json`:

```json
{
  "id": "my-app",
  "name": "My App",
  "version": "0.1.0",
  "icon": "🧩",
  "default": false,
  "entry": { "routes": "src/routes" },
  "description": "What this app does."
}
```

| Field | Required | Notes |
|---|---|---|
| `id` | yes | kebab-case, unique, matches the directory name |
| `name` | yes | shown in the nav bar and launcher |
| `version` | yes | semver-ish string |
| `icon` | no | emoji/text shown next to the name |
| `default` | no | at most one app; it becomes the `/` landing experience |
| `entry.routes` | yes | path (relative to the app dir) of the route tree |
| `description` | no | shown on the launcher card |

## 2. Write the routes

Your `src/routes/` is a standard SvelteKit route tree. It gets mounted under
`/app/my-app`, so a file at `src/routes/foo/+page.svelte` is served at
`/app/my-app/foo`.

Routes can use `+page.server.ts` load functions and form actions exactly as in a
standalone SvelteKit app.

## 3. Import shared modules from the core

The core re-exports shared libraries under `$lib`. Import them directly from their
specific subpaths (avoid the top-level `$lib` barrel in client code, because it
also re-exports server-only modules that pull in `node:fs`).

```ts
// client-safe helpers
import { renderMarkdown } from '$lib/markdown/render';
import { appBase } from '$lib/apps/base';

// server-only helpers (only in +page.server.ts / +server.ts / +layout.server.ts)
import { listCurricula, readCurriculum } from '$lib/server/state';
import { startAssignment } from '$lib/server/cli';
```

Key shared modules:

| Module | Purpose |
|---|---|
| `$lib/markdown/render` | `renderMarkdown(md)` — markdown + KaTeX to HTML |
| `$lib/apps/base` | `appBase(pathname)` — the app's mount path (`/app/my-app`) |
| `$lib/server/state` | read curricula, assignments, prompts, answers |
| `$lib/server/cli` | shell out to `curriculum.py` (never write JSON directly) |
| `$lib/components/*` | `SplitEditor`, `MarkdownView`, `Sidebar`, `PreviewToggle` |

## 4. Build correct links with `appBase`

Because your app is mounted under `/app/<id>`, internal links must be prefixed.
Derive the base from the current URL instead of hardcoding `/app/<id>`:

```svelte
<script lang="ts">
  import { page } from '$app/state';
  import { appBase } from '$lib/apps/base';

  const base = $derived(appBase(page.url.pathname));
</script>

<a href={`${base}/detail`}>Detail</a>
```

Hardcoding `/detail` (root-relative) would 404, since the real path is
`/app/my-app/detail`.

## 5. Run it

```bash
cd /home/debu/gakkou/gakkou-core
npm run dev      # runs scripts/sync-apps.mjs first, which mounts your app
```

The sync script (auto-run before `dev`, `build`, `check`, `preview`) symlinks
`apps/my-app/src/routes` into `gakkou-core/src/routes/app/my-app`, so SvelteKit's
build picks it up. New apps are discovered on the next `dev`/`build` (a server
restart).

## Constraints

- Do **not** write `state/*.json` directly from app code — go through
  `curriculum.py` via `$lib/server/cli`.
- Do **not** import from `gakkou-core/src` beyond the provided `$lib` exports.
- Keep server-only imports out of `+page.svelte` / client components.
- The core provides global Tailwind; do not ship a competing `app.css`.

## Reference

See `apps/assignments/` for a complete, working example (the default app).
See `app-system-spec.md` §4 for the full manifest contract.
