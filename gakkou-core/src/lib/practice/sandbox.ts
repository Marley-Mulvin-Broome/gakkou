// Practice sandbox — run question-type `module.js` files safely.
//
// ## Evaluation approach (documented)
//
// Question modules are authored as ESM files using `export function generate`
// and `export function mark` (app-system-spec.md §5.3). `node:vm` cannot natively
// evaluate `export` syntax (that requires a real module loader), so rather than
// depend on the heavier, environment-sensitive `isolated-vm` in v1, we take a
// pragmatic route that still honours §7's requirements (timeout, no Node globals):
//
//  1. Read the module source and transform ESM `export function X(...)` into
//     plain `function X(...)` declarations, collecting the exported names. This
//     is a tiny, regex-driven transform sufficient for the documented contract.
//  2. Evaluate the transformed source in a fresh `node:vm` context whose only
//     injected globals are an allowlist (`Math`, `JSON`, `Number`, `String`,
//     `Boolean`, `Array`, `Object`, `parseInt`, `parseFloat`, `isFinite`,
//     `isNaN`, `Infinity`, `NaN`, `undefined`) plus the mathjs namespace exposed
//     as `math` (alias `mathjs`) and `normalizeLatex` (a pure LaTeX → mathjs
//     normaliser, see latex.ts). The normaliser's source is serialised into the
//     worker and evaluated inside each fresh vm context, so module code can call
//     the bare global `normalizeLatex(userAnswer)`. Node globals (`require`,
//     `process`, `Buffer`, timers) are not reachable from module code. Standard
//     JS built-ins that vm provides by default (e.g. `Function`, `eval`,
//     `globalThis`) remain, which mathjs relies on — but they do not expose Node.
//  3. Evaluation runs inside a dedicated `worker_threads` worker; a hard
//     wall-clock watchdog terminates the worker (and `vm.runInContext` also
//     receives a `{ timeout }` budget). This prevents infinite loops from
//     hanging the server.
//  4. `generate` receives a deterministic seeded PRNG (mulberry32) and an
//     optional per-run scratch `state`; `mark` is a pure function of
//     `(seed, answer)` and receives no state.
//  5. Each request runs in a FRESH vm context, so module top-level state cannot
//     persist between calls. Per-run memory therefore has to round-trip: the
//     module mutates the JSON-plain `state` object it was handed, the worker
//     serialises it back with the result, and the caller threads that returned
//     state into the next `generate` call for the same question type. `mark`
//     must not depend on `state`; anything it needs belongs in the returned
//     `seed` string.
//
// ## Worker pool
//
// Workers are NOT created per call. A bounded pool (see workerPool.ts) keeps up
// to `GAKKOU_SANDBOX_POOL_SIZE` (default 4) live workers and hands one to each
// generate/mark request for the duration of that request. This amortises two
// per-question costs: worker-thread startup, and the one-off mathjs load.
//
// ## Isolation semantics (IMPORTANT — changed by pooling)
//
//   * Module top-level state is ISOLATED per request. Every request builds a
//     fresh `vm.createContext`, so a module's own `let cache = {}` (or any
//     global it touches) does not leak between questions — even when the same
//     worker handles consecutive requests.
//   * `math` mutations PERSIST for the lifetime of a pooled worker. `math`
//     (mathjs) is loaded once into the worker's outer scope and shared across
//     every request that worker handles. A mutation such as
//     `math.import(...)` / assigning onto the namespace is therefore visible to
//     subsequent requests on the same worker, whereas before pooling each call
//     got a fresh worker and thus fresh mathjs. Do not rely on a pristine
//     `math` namespace across calls.
//
// `math` is still resolved lazily (only the first time a request touches it),
// and still intentionally not frozen — authors may extend it, now with the
// documented cross-request persistence within a worker.
//
// `math` is loaded from an entry path resolved in the parent (see workerPool.ts)
// and injected into the vm context, so modules can use `math.simplify`,
// `math.parse`, `math.evaluate`, etc. for robust equal-enough answer checking;
// the strictness policy is left to the author.
//
// Question modules are trusted-ish single-user content (spec §7), so this
// transform-based approach is acceptable; `isolated-vm` remains the documented
// upgrade path if third-party packs become a concern.

import { promises as fsp } from 'node:fs';
import { runGenerateInWorker, runInWorker } from './workerPool';
import type { GeneratedQuestion, GenerateState, MarkResult } from './questionTypes';

export { closePool, poolStats } from './workerPool';
export type { PoolStats } from './workerPool';

// `raw` is the worker's generate success payload. The primary contract is the
// wrapper `{ result, state }`; a bare result is also accepted defensively.
function validateGeneratedQuestion(raw: unknown): GeneratedQuestion {
	if (typeof raw !== 'object' || raw === null) {
		throw new Error('generate() returned a non-object');
	}
	const wrapper = raw as Record<string, unknown>;
	const r = (
		'result' in wrapper && typeof wrapper.result === 'object' && wrapper.result !== null
			? wrapper.result
			: wrapper
	) as Record<string, unknown>;
	if (typeof r.prompt !== 'string') {
		throw new Error('generate() result missing string `prompt`');
	}
	if (typeof r.seed !== 'string') {
		throw new Error('generate() result missing string `seed`');
	}
	const result: GeneratedQuestion = { prompt: r.prompt, seed: r.seed };
	if (Array.isArray(r.options)) {
		result.options = r.options.filter(
			(o): o is { text: string } =>
				typeof o === 'object' && o !== null && typeof (o as { text?: unknown }).text === 'string'
		);
	}
	// The post-generate scratch state, when the worker carried it back as an
	// object. Anything else is ignored; state is server-internal only.
	if (typeof wrapper.state === 'object' && wrapper.state !== null) {
		result.state = wrapper.state as GenerateState;
	}
	return result;
}

function validateMarkResult(raw: unknown): MarkResult {
	if (typeof raw !== 'object' || raw === null) {
		throw new Error('mark() returned a non-object');
	}
	const r = raw as Record<string, unknown>;
	if (typeof r.correct !== 'boolean') {
		throw new Error('mark() result missing boolean `correct`');
	}
	if (typeof r.marks !== 'number' || typeof r.maxMarks !== 'number') {
		throw new Error('mark() result missing numeric `marks`/`maxMarks`');
	}
	const result: MarkResult = {
		correct: r.correct,
		marks: r.marks,
		maxMarks: r.maxMarks
	};
	if (typeof r.solution === 'string') result.solution = r.solution;
	return result;
}

export interface GenerateQuestionOptions {
	/** Per-run scratch state for this question type. Omit for a stateless call. */
	state?: GenerateState;
}

/**
 * Generate one question by running the module's `generate(rng, state)` in the
 * sandbox. `seed` is the numeric session seed from which the deterministic PRNG
 * is derived. The optional per-run `state` is mutated by the module and returned
 * on the result as the post-generate state (server-internal only).
 */
export async function generateQuestion(
	modulePath: string,
	seed: number,
	options?: GenerateQuestionOptions
): Promise<GeneratedQuestion> {
	const source = await fsp.readFile(modulePath, 'utf8');
	const response = await runGenerateInWorker({
		kind: 'generate',
		source,
		seed,
		state: options?.state ?? {}
	});
	return validateGeneratedQuestion(response);
}

/**
 * Mark an answer by running the module's `mark(seed, answer)` in the sandbox.
 */
export async function markAnswer(modulePath: string, seed: string, answer: unknown): Promise<MarkResult> {
	const source = await fsp.readFile(modulePath, 'utf8');
	// `mark` is pure in (seed, answer); it receives the opaque question seed string.
	const result = await runInWorker({ kind: 'mark', source, seed: 0, questionSeed: seed, answer });
	return validateMarkResult(result);
}
