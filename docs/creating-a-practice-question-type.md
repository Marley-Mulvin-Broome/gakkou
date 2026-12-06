# Creating a Practice Question Type

Practice questions are generated and marked by small, sandboxed JavaScript
modules. Each **question type** defines *how* questions of a certain kind are
produced and graded; **practice modules** (defined per curriculum) pull in question
types and track mastery.

## Overview

- Question types live in `/home/debu/gakkou/practice/question-types/<type-id>/`.
- Each type has a `manifest.json` and a `module.js`.
- `module.js` runs in a `node:vm` sandbox (bounded worker-thread pool + timeout,
  no Node globals) and exposes two pure functions: `generate(rng, state)` and
  `mark(seed, answer)`.
- Inside the sandbox, the [mathjs](https://mathjs.org/) library is available as
  `math` (alias `mathjs`) for parsing/simplifying/evaluating expressions.
- A pure `normalizeLatex(input) -> string` helper is available as a bare global
  for accepting LaTeX-style student answers (see below).
- A type may optionally ship a custom Svelte component for richer answer input
  (e.g. a live LaTeX preview).

## Directory structure

```
practice/
├── question-types/
│   └── my-question-type/
│       ├── manifest.json        # required
│       ├── module.js            # required (generate + mark)
│       └── component.svelte     # optional (custom input component)
└── <curriculum-id>/
    └── modules.json             # practice modules for a curriculum
```

## 1. Write the manifest

`practice/question-types/my-question-type/manifest.json`:

```json
{
  "id": "my-question-type",
  "name": "My Question Type",
  "version": "0.1.0",
  "ui": "expression"
}
```

| Field | Required | Notes |
|---|---|---|
| `id` | yes | kebab-case, unique, matches the directory name |
| `name` | yes | human label |
| `version` | yes | semver-ish |
| `ui` | yes | fallback template widget (see below) |
| `component` | no | `{ "path": "component.svelte", "scope": "input" \| "full" }` |

`ui` is one of the built-in template widgets:

| `ui` | Answer shape |
|---|---|
| `expression` | free-text math input → `string` |
| `multiple-choice` | `number` (selected option index) |
| `numeric` | `number` |
| `boolean` | `boolean` |
| `markdown-answer` | CodeMirror editor → `string` |

## 2. Write `module.js`

`module.js` uses ESM `export` syntax but runs sandboxed (no `import`/`require`, no
Node globals). It exposes two functions: `generate` (seeded and stateful within a
run) and `mark` (a pure function of its inputs).

```js
// generate(rng, state) -> { prompt, seed }
//   rng:   seeded PRNG; use it for all randomness
//   state: per-run, JSON-plain, MUTABLE scratch object (mutate it, don't reassign)
//   prompt: markdown + LaTeX string shown to the user
//   seed:   opaque string that identifies this exact question for marking
export function generate(rng, state) {
  const n = rng.int(2, 9);
  const a = rng.int(1, 12);
  const seed = JSON.stringify({ a, n });
  const prompt = `Differentiate $${a}x^{${n}}$ with respect to $x$.`;
  return { prompt, seed };
}

// mark(seed, answer) -> { correct, marks, maxMarks, solution? }
//   deterministic pure function of (seed, answer); receives NO state
export function mark(seed, answer) {
  const { a, n } = JSON.parse(seed);
  const expected = `${a * n}x^${n - 1}`;
  const correct = String(answer).trim() === expected;
  return { correct, marks: correct ? 1 : 0, maxMarks: 1, solution: `$${expected}$` };
}
```

### Per-run `state` (dedup & variety)

`generate` also receives a second argument, `state`: a **per-run, JSON-plain,
mutable scratch object** for this question type. It is handed to the first draw
of a fresh run as `{}`, and the server threads the state your `generate` returns
back into the next draw of the same type within that run. It resets to `{}` each
new run.

**Mutate it — do not reassign it.** The sandbox serialises the object back with
the result, so `state = {}` (rebinding the parameter) is lost; `state.used = []`
(or `state.used.push(...)`) is visible to the next draw.

**Why it exists.** Module top-level state does **not** persist between calls:
every request runs in a fresh `node:vm` context, so a module-level `let cache = {}`
is empty on the next question. `state` is how a type remembers what it has
already produced within a single run — for example, to avoid repeating a
question until its pool is exhausted.

```js
export function generate(rng, state) {
  state.used = state.used || [];
  let n;
  do { n = rng.int(2, 9); } while (state.used.indexOf(n) !== -1);
  state.used.push(n);
  return { prompt: `...`, seed: JSON.stringify({ n }) };
}
```

**`mark` receives no state.** It stays a pure function of `(seed, answer)`.
Anything `mark` needs must be packed into the returned `seed` string; never rely
on `state` there.


### mathjs (`math`)

The sandbox injects [mathjs](https://mathjs.org/) into the vm context as `math`
(also aliased as `mathjs`). Use it for robust answer checking instead of ad-hoc
string normalisation — `math.simplify`, `math.parse`, `math.evaluate`, etc.

```js
// Equal-enough: their difference simplifies to zero.
function equivalent(user, expected) {
  try {
    return math.simplify(`(${expected}) - (${user})`).toString() === '0';
  } catch {
    return false;
  }
}

export function mark(seed, answer) {
  const { a, n } = JSON.parse(seed);
  const expected = `${a * n}x^${n - 1}`;
  const correct = equivalent(String(answer ?? ''), expected);
  return { correct, marks: correct ? 1 : 0, maxMarks: 1, solution: `$${expected}$` };
}
```

This accepts any algebraically-equivalent form (`24x^3`, `24*x^3`, `12*2x^3`,
`x^3*24`, `(12*2)x^3`, …). **The equality policy is entirely up to you** — the
sandbox only provides the library. For example, you may require a particular
form, apply `math.rationalize`, compare `math.parse(...).equals(...)`, or set a
tolerance with `math.abs(a - b) < eps`.

### normalizeLatex (LaTeX answers)

Students often type answers in LaTeX (KaTeX-style). The sandbox exposes a pure
global `normalizeLatex(input)` that converts common LaTeX into mathjs syntax:
`\frac{A}{B}` → `((A)/(B))` (nesting handled), `\sqrt{A}` / `\sqrt[n]{A}`,
grouping braces (`x^{3}` → `x^(3)`), `\cdot`/`\times`/`\div`, Greek letters
(`\pi`, `\theta`, …), named functions (`\sin`, `\ln`, …), `\infty`, and the
`\left…\right` / spacing / delimiter macros. It never throws and is harmless on
input that is already mathjs.

Use it in `equivalent` (or equivalent) before parsing:

```js
function equivalent(user, expected) {
  try {
    const normalized = normalizeLatex(String(user ?? ''));
    return math.simplify(`(${expected}) - (${normalized})`).toString() === '0';
  } catch {
    return false;
  }
}
```

This accepts both plain mathjs (`24x^3`, `x/2`) and LaTeX (`\frac{24x^3}{1}`,
`x^{3}`, `\left(24x^{3}\right)`). `normalizeLatex` is defined inside the vm
context (its source is serialised into the worker), so it is not a module import
— just call it like `math`. It exposes no Node API and does not weaken the
sandbox allowlist.

Notes:

- **mathjs is loaded once per pooled worker and reused** across requests. The
  sandbox keeps a small bounded pool of live workers (default 4, configurable via
  the `GAKKOU_SANDBOX_POOL_SIZE` env var). `math` is required lazily the first
  time a worker touches it, then stays warm in that worker's outer scope, so
  repeated `generate`/`mark` calls avoid re-paying the load cost.
- **`math` mutations persist for the lifetime of a pooled worker.** Because the
  same namespace instance is shared by every request a worker handles, a
  mutation such as `math.import(...)` (or assigning onto the namespace) is
  visible to *subsequent* requests on that worker. Do not assume a pristine
  `math` between calls.
- **Your module's top-level state is still isolated per request.** Every
  `generate`/`mark` call runs in a fresh `node:vm` context, so module-level
  variables (`let cache = {}`, counters, etc.) never leak between questions.
- The namespace is deliberately not frozen, so you *may* extend it if you want
  extra helpers — just remember the point above.
- Only the first request on a worker pays the mathjs load, so keep `mark`
  lightweight regardless.

### Rules

- **`generate` is seeded.** Use the injected `rng` (`{ random(): number, int(min,max): number }`)
  for all randomness so a session can be regenerated deterministically.
- **`state` is per-run scratch, not persisted.** Use it for dedup/variety within a
  run; never for anything `mark` needs.
- **`mark` is pure.** Given the same `(seed, answer)`, it must always return the
  same result. Do not call `rng` or read global state in `mark`.
- **`seed` is opaque.** It's a string you fully control; pack whatever state
  `mark` needs (JSON is convenient). Never store answers server-side — re-derive
  from the seed.
- **`answer`** is the serialisable shape matching your `ui`/component (string,
  number, boolean).

## 3. Optional: custom Svelte component

To override the template widget (e.g. show a live KaTeX preview as the user types),
add a component and reference it in the manifest:

```json
"component": { "path": "component.svelte", "scope": "input" }
```

- `scope: "input"` — component replaces the answer-input area only; the core still
  renders the prompt from the question data.
- `scope: "full"` — component takes over the entire question card.

Component contract (Svelte 5):

```svelte
<script lang="ts">
  let { answer, onAnswer, prompt }: {
    answer: unknown;
    onAnswer: (value: unknown) => void;
    prompt?: string;      // only in "input" scope
  } = $props();
</script>

<input bind:value={answer} oninput={() => onAnswer(answer)} />
```

For `full` scope, the component instead receives `{ question: { prompt, seed }, onAnswer }`.

Components are trusted build-time client code (only `generate`/`mark` are
sandboxed). They are auto-discovered via `import.meta.glob` under
`practice/question-types/**`; a restart/rebuild is needed after adding or editing
one. If a declared component is missing, the core falls back to the `ui` template.

## 4. Define a practice module

`practice/<curriculum-id>/modules.json`:

```json
{
  "curriculum_id": "math1231-calculus",
  "modules": [
    {
      "id": "chain-rule",
      "title": "Chain Rule Drill",
      "order": 1,
      "questionTypes": ["my-question-type"],
      "masteryThreshold": 3,
      "questionsPerRun": 5
    }
  ]
}
```

| Field | Notes |
|---|---|
| `id` | unique module id within the curriculum |
| `title` | shown in the UI |
| `order` | display order |
| `questionTypes` | list of question-type ids to draw from |
| `masteryThreshold` | consecutive perfect runs to reach `mastered` (default 3) |
| `questionsPerRun` | questions generated per practice session |

## Mastery model

- A module is `mastered` after `masteryThreshold` **consecutive** perfect runs.
- An imperfect run resets the streak to 0 (Khan-style: sustained correctness).
- State is written to `state/<curriculum-id>.practice.json` via
  `curriculum.py practice-record`, never directly by the app.

## Reference

See `practice/question-types/random-derivative/` for a working example (with a
custom `component.svelte` showing a live LaTeX preview). See `app-system-spec.md`
§5 for the full contract, §7 for sandboxing details.
