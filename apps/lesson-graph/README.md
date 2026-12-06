# Lesson Graph

A gakkou add-on app that renders a curriculum's lessons as an interactive graph,
built on **svelte-flow** (the Svelte 5 port of xyflow) with **@dagrejs/dagre**
for automatic layout.

- Curricula list at `/app/lesson-graph`.
- Per-curriculum graph at `/app/lesson-graph/<curriculumId>`.

## What it shows

- **Modules** — lessons are grouped into bands. A "combined" (milestone) lesson
  ends its module; the next lesson starts a new one.
- **Nodes** — one per lesson, labelled `L<id>: <title>`, coloured by status
  (`completed` green, `in_progress` amber, `pending` blue). Milestones are drawn as
  dashed rounded rectangles with a "Milestone" badge and their `core_idea`.
- **Edges** — arrows from each milestone's `combines` lessons to the milestone
  ("reviews"), plus an implicit left-to-right progression between consecutive unit
  lessons within a module.
- **Interactivity** — pan (drag), zoom (scroll wheel / pinch), zoom-in/out and fit
  controls, and a minimap. Hovering a node shows its `core_idea`.

## Layout algorithm

1. Iterate lessons in order, accumulating into a module; close the module after
   each `type === "combined"` lesson.
2. Run dagre (`rankdir: LR`) per module to get overlap-free, layered positions and
   orthogonal/curved edge routing. Units flow left-to-right; the milestone sits to
   the right of its reviewed lessons.
3. Stack the laid-out modules vertically in curriculum order, then hand the node
   positions to svelte-flow (`<SvelteFlow>`), which renders the pan/zoom canvas,
   background, controls, minimap and edges (smoothstep routing with arrowheads).

## Data

- Server load reads `readCurriculum(id)` from `$lib/server/state` and returns a clean
  `{ curriculumName, lessons: [{ id, title, status, type, combines, core_idea }] }`.
- Missing/invalid curricula return `error(404, ...)`.

## Structure

```
apps/lesson-graph/
├── manifest.json
├── README.md
└── src/
    └── routes/
        ├── +layout.svelte
        ├── +page.svelte
        ├── +page.server.ts
        ├── _components/
        │   ├── Graph.svelte        # svelte-flow + dagre wiring
        │   ├── LessonNode.svelte   # custom node (unit / milestone)
        │   ├── DagreEdge.svelte    # custom smoothstep edge
        │   └── types.ts            # shared GraphLesson type
        └── [curriculum]/
            ├── +page.svelte
            └── +page.server.ts
```
