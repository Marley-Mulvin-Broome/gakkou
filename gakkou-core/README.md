# gakkou-core

A barebones SvelteKit shell that discovers, registers, and mounts add-on "apps"
from an `apps/` directory, each described by a `manifest.json`. The core contains
no domain logic beyond app registration and shared plumbing.

## Stack

- SvelteKit (Svelte 5) + TypeScript
- TailwindCSS v4 via the Vite plugin (CSS-first `@import "tailwindcss"`)
- `@sveltejs/adapter-auto`
- Shared libs: `marked` + KaTeX markdown rendering, `gray-matter`, CodeMirror,
  `paneforge`, and curriculum state helpers (see below).

## Layout

```
src/
├── app.css               # Tailwind entry
├── app.d.ts
├── app.html
├── lib/
│   ├── index.ts          # barrel re-exporting shared libs (import from `$lib`)
│   ├── apps/
│   │   ├── manifest.ts   # AppManifest / AppEntry types
│   │   └── registry.ts   # server-side manifest discovery
│   ├── server/
│   │   ├── state.ts      # shared curriculum read/write helpers
│   │   └── cli.ts        # CLI shell-out (curriculum.py)
│   └── markdown/
│       ├── render.ts
│       └── mathExtension.ts
└── routes/
    ├── +layout.svelte    # top nav listing registered apps
    ├── +page.svelte      # app launcher
    └── app/[appId]/      # placeholder for mounted app route trees
```

## App registry

`registry.ts` scans the `apps/` directory for `manifest.json` files and validates
them. The apps root is resolved in this order:

1. `GAKKOU_APPS_ROOT` env var (if set)
2. `<cwd>/../apps`
3. `<cwd>/apps`

Apps live in the parent directory (`/home/debu/gakkou/apps/`), not inside
gakkou-core. Each app directory has a `manifest.json`:

```json
{
  "id": "assignments",
  "name": "Assignments",
  "version": "0.1.0",
  "icon": "📝",
  "default": true,
  "entry": { "routes": "src/routes", "lib": "src/lib" },
  "description": "Work through curriculum assignments."
}
```

Exposed helpers: `listApps()` and `getDefaultApp()`.

## Run

```bash
npm install
npm run dev
```

Other scripts: `npm run build`, `npm run check` (svelte-check), `npm run test:e2e`
(Playwright).
