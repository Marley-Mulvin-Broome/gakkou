// Sandbox worker pool — a bounded set of reusable `worker_threads` Workers.
//
// Historically each `generateQuestion`/`markAnswer` call spawned a fresh Worker,
// posted one message, awaited one response and terminated it. That paid two
// costs per question: (a) worker-thread startup, and (b) a fresh mathjs load
// (~hundreds of ms) in every worker, even though a practice session generates
// and marks many questions in a loop.
//
// This module keeps a small pool of live workers. Each request still runs in a
// NEW `node:vm` context (so module top-level state is isolated per request and
// cannot leak between questions), but the worker thread and its outer-scope
// `mathCache` are reused. See sandbox.ts for the public API and the full
// isolation-semantics note.
//
// Responsibilities here: worker source, pooling (acquire/release/destroy),
// sizing, idle lifetime, and the request/watchdog protocol.

import { Worker } from 'node:worker_threads';
import { createRequire } from 'node:module';
import type { GenerateState, SeededRng } from './questionTypes';
import { normalizeLatex } from './latex';

// Resolve mathjs's entry path in the parent and hand it to each worker via
// `workerData`. The worker is evaluated with `{ eval: true }`, so its own
// `require` resolution can be cwd-fragile; resolving here is robust.
const MATHJS_PATH = createRequire(import.meta.url).resolve('mathjs');

// Serialise the (pure, dependency-free) `normalizeLatex` definition so the
// worker can re-create it as a global inside each fresh vm context. See
// latex.ts for the self-containment requirement that makes this safe.
const NORMALIZE_LATEX_SOURCE = `var normalizeLatex = ${normalizeLatex.toString()};`;

// Extra watchdog budget granted once a worker reports it is loading mathjs.
const MATHJS_LOAD_GRACE_MS = 5_000;

const DEFAULT_TIMEOUT_MS = 1000;

// Hard timeout grace: the watchdog fires slightly after the module's own vm
// timeout budget so a normal `{ timeout }` rejection wins where possible.
const WATCHDOG_GRACE_MS = 250;

// Pool sizing. Bounded and env-configurable; parsed defensively so a malformed
// value can never disable the cap or wedge the app under load.
const DEFAULT_POOL_SIZE = 4;
const MIN_POOL_SIZE = 1;
const MAX_POOL_SIZE = 32;

function parsePoolSize(raw: string | undefined): number {
	if (raw === undefined || raw.trim() === '') return DEFAULT_POOL_SIZE;
	const parsed = Number(raw);
	if (!Number.isFinite(parsed)) return DEFAULT_POOL_SIZE;
	return Math.min(Math.max(Math.trunc(parsed), MIN_POOL_SIZE), MAX_POOL_SIZE);
}

const POOL_SIZE = parsePoolSize(process.env.GAKKOU_SANDBOX_POOL_SIZE);

// Idle workers are terminated after this long so a burst of traffic does not
// pin N threads (and their loaded mathjs) forever.
const IDLE_TTL_MS = 30_000;

// The self-contained worker entry point. Serialised via .toString() into the
// worker source below; it must not reference any module-scope imports.
function workerRun(): void {
	const { parentPort, workerData } = require('node:worker_threads') as {
		parentPort: { on: (ev: string, cb: (m: unknown) => void) => void; postMessage: (m: unknown) => void };
		workerData: { mathjsPath: string };
	};
	const vm = require('node:vm') as {
		createContext: (s: object) => object;
		runInContext: (code: string, ctx: object, opts: { timeout: number }) => unknown;
	};
	const nodeRequire = require as (id: string) => unknown;

	// mathjs is loaded lazily, on first access from module code. Loading is
	// expensive, and many modules never touch `math`; deferring keeps the common
	// generate/mark path fast. Once loaded, `mathCache` lives in the worker's
	// outer scope and is shared by every request this worker handles (see the
	// isolation note in sandbox.ts).
	let mathCache: unknown;
	const loadMath = (): unknown => {
		if (mathCache === undefined) {
			// Tell the parent so it can extend the watchdog budget for the one-off
			// library load (see MATHJS_LOAD_GRACE_MS).
			parentPort.postMessage({ loadingMath: true });
			mathCache = nodeRequire(workerData.mathjsPath);
		}
		return mathCache;
	};

	function makeRng(seed: number): SeededRng {
		let state = seed >>> 0;
		const random = (): number => {
			state += 0x6d2b79f5;
			let t = state;
			t = Math.imul(t ^ (t >>> 15), t | 1);
			t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
		return {
			random,
			int: (min: number, max: number) => min + Math.floor(random() * (max - min + 1))
		};
	}

	// Transform `export function X(...)` -> `function X(...)`, collecting names.
	function transformModule(source: string): { body: string; exports: string[] } {
		const exported: string[] = [];
		const body = source.replace(
			/export\s+function\s+([A-Za-z_$][\w$]*)\s*\(/g,
			(_m: string, name: string) => {
				exported.push(name);
				return `function ${name}(`;
			}
		);
		return { body, exports: exported };
	}

	interface Msg {
		kind: 'generate' | 'mark';
		source: string;
		normalizeLatexSource?: string;
		seed: number;
		questionSeed?: string;
		answer?: unknown;
		state?: unknown;
		timeoutMs: number;
	}

	// Guarantee JSON-plain state for the round-trip back to the parent. A
	// module author's state mistake (e.g. stashing a function) must not break
	// the whole generate call, so on serialization failure we fall back to {}.
	function sanitizeState(state: unknown): unknown {
		try {
			return JSON.parse(JSON.stringify(state ?? {}));
		} catch {
			return {};
		}
	}

	parentPort.on('message', (raw: unknown) => {
		const msg = raw as Msg;
		try {
			const { body, exports } = transformModule(msg.source);

			// A FRESH context per request: module top-level state does not leak
			// across questions even though the worker thread (and mathjs) is
			// reused.
			//
			// Allowlist of pure globals; nothing from Node is exposed. `math`
			// (and its `mathjs` alias) is the lazily-loaded mathjs namespace,
			// exposed via a getter so it is only required on first access.
			// Intentionally not frozen — mutations persist on this worker.
			const sandbox: Record<string, unknown> = {
				Math: Object.freeze(Math),
				JSON: Object.freeze(JSON),
				Number,
				String,
				Boolean,
				Array,
				Object,
				parseInt,
				parseFloat,
				isFinite,
				isNaN,
				Infinity,
				NaN,
				undefined
			};
			for (const name of ['math', 'mathjs']) {
				Object.defineProperty(sandbox, name, {
					enumerable: true,
					configurable: true,
					get: loadMath
				});
			}

			const context = vm.createContext(sandbox) as Record<string, unknown>;

			// `normalizeLatex` (LaTeX → mathjs normalisation) is defined INSIDE
			// the vm context, exactly like the allowlisted globals. The parent
			// serialises the pure function's source and sends it with every
			// request; evaluating the declaration here makes it a global of this
			// fresh context. It references no Node API, so isolation is preserved.
			if (msg.normalizeLatexSource) {
				vm.runInContext(msg.normalizeLatexSource, context, { timeout: msg.timeoutMs });
			}

			vm.runInContext(body, context, { timeout: msg.timeoutMs });

			const mod: Record<string, unknown> = {};
			for (const name of exports) {
				const value = context[name];
				if (typeof value !== 'function') {
					throw new Error(`module export '${name}' is not a function`);
				}
				mod[name] = value;
			}

			if (msg.kind === 'generate') {
				if (typeof mod.generate !== 'function') {
					throw new Error('module does not export generate()');
				}
				const result = (mod.generate as (rng: SeededRng, state: unknown) => unknown)(
					makeRng(msg.seed),
					msg.state
				);
				parentPort.postMessage({ ok: true, result, state: sanitizeState(msg.state) });
			} else {
				if (typeof mod.mark !== 'function') {
					throw new Error('module does not export mark()');
				}
				const result = (mod.mark as (seed: string, answer: unknown) => unknown)(
					msg.questionSeed ?? '',
					msg.answer
				);
				parentPort.postMessage({ ok: true, result });
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			parentPort.postMessage({ ok: false, error: message });
		}
	});
}

// Build the worker source by serialising workerRun. The body references
// `require`/`parentPort`/`vm`, which exist only inside the worker's CommonJS-ish
// eval context — never in this module's scope.
const WORKER_CODE = `${workerRun.toString()}\nworkerRun();`;

interface WorkerResponse {
	ok: boolean;
	result?: unknown;
	state?: unknown;
	error?: string;
	loadingMath?: boolean;
}

interface PooledWorker {
	worker: Worker;
	state: 'idle' | 'active' | 'dead';
	idleTimer?: NodeJS.Timeout;
}

export interface PoolStats {
	created: number;
	reused: number;
	idle: number;
	active: number;
	size: number;
	closed: boolean;
}

export type SandboxKind = 'generate' | 'mark';

export interface SandboxRequest {
	kind: SandboxKind;
	source: string;
	seed: number;
	questionSeed?: string;
	answer?: unknown;
	state?: unknown;
}

export interface GenerateResponse {
	result: unknown;
	state: GenerateState;
}

const records = new Map<Worker, PooledWorker>();
const idle: PooledWorker[] = [];
const waiters: Array<(worker: Worker) => void> = [];
const closeResolvers: Array<() => void> = [];

let activeCount = 0;
let createdCount = 0;
let reusedCount = 0;
let closed = false;

function removeFromIdle(rec: PooledWorker): void {
	const index = idle.indexOf(rec);
	if (index !== -1) idle.splice(index, 1);
}

function maybeResolveClose(): void {
	if (closeResolvers.length === 0) return;
	// Resolve once fully drained, or if the pool was reopened (a later acquire
	// supersedes the close; we must not leave the close promise hanging).
	if (closed && (activeCount !== 0 || records.size !== 0)) return;
	const pending = closeResolvers.splice(0);
	for (const resolve of pending) resolve();
}

// Reopen a closed pool. Called when a checkout arrives after closePool() so the
// API stays usable; flushes any pending closePool() promise (see above).
function reopen(): void {
	if (!closed) return;
	closed = false;
	maybeResolveClose();
}

function spawnWorker(): PooledWorker {
	const worker = new Worker(WORKER_CODE, {
		eval: true,
		workerData: { mathjsPath: MATHJS_PATH }
	});
	const rec: PooledWorker = { worker, state: 'idle' };
	records.set(worker, rec);
	createdCount++;
	// If the worker dies on its own (crash, external terminate), keep the pool
	// bookkeeping consistent and give any waiter a replacement.
	const onDead = (): void => teardownDead(worker);
	worker.once('error', onDead);
	worker.once('exit', onDead);
	return rec;
}

function teardownDead(worker: Worker): void {
	const rec = records.get(worker);
	if (!rec) return;
	if (rec.idleTimer) clearTimeout(rec.idleTimer);
	records.delete(worker);
	removeFromIdle(rec);
	if (rec.state === 'active') activeCount--;
	rec.state = 'dead';
	maybeResolveClose();
	ensureCapacityForWaiters();
}

function checkoutWorker(rec: PooledWorker): Worker {
	if (rec.idleTimer) {
		clearTimeout(rec.idleTimer);
		rec.idleTimer = undefined;
	}
	rec.state = 'active';
	activeCount++;
	rec.worker.ref();
	return rec.worker;
}

function armIdleTimer(rec: PooledWorker): void {
	rec.idleTimer = setTimeout(() => {
		if (rec.state !== 'idle') return;
		destroy(rec.worker);
	}, IDLE_TTL_MS);
	rec.idleTimer.unref();
}

// Serve queued checkouts with idle workers, or lazy-spawn up to the cap.
function ensureCapacityForWaiters(): void {
	if (waiters.length === 0) return;
	// Reopen: a waiter implies the pool is wanted again (see closePool docs).
	reopen();
	while (waiters.length > 0) {
		const rec = idle.shift();
		if (rec) {
			if (rec.state !== 'idle') continue;
			reusedCount++;
			waiters.shift()!(checkoutWorker(rec));
			continue;
		}
		if (records.size < POOL_SIZE) {
			waiters.shift()!(checkoutWorker(spawnWorker()));
			continue;
		}
		break;
	}
}

/**
 * Check out a worker for a single request. Prefers an idle worker (counted as a
 * reuse); otherwise lazily spawns one if under the cap; otherwise resolves FIFO
 * once a worker is released. The caller owns the worker until `release`/`destroy`.
 */
export function acquire(): Promise<Worker> {
	reopen();
	// Fairness: drain queued waiters first so a fresh checkout cannot grab a
	// free slot ahead of them.
	ensureCapacityForWaiters();
	if (waiters.length > 0) {
		return new Promise<Worker>((resolve) => {
			waiters.push(resolve);
		});
	}
	while (idle.length > 0) {
		const rec = idle.shift()!;
		if (rec.state !== 'idle') continue;
		reusedCount++;
		return Promise.resolve(checkoutWorker(rec));
	}
	if (records.size < POOL_SIZE) {
		return Promise.resolve(checkoutWorker(spawnWorker()));
	}
	return new Promise<Worker>((resolve) => {
		waiters.push(resolve);
	});
}

/**
 * Return a checked-out worker to the pool. If a waiter is queued it is handed
 * the still-active worker; otherwise the worker goes idle (unref'd + TTL'd).
 */
export function release(worker: Worker): void {
	const rec = records.get(worker);
	if (!rec || rec.state !== 'active') return;
	const waiter = waiters.shift();
	if (waiter) {
		reopen();
		waiter(worker);
		return;
	}
	if (closed) {
		destroy(worker);
		return;
	}
	rec.state = 'idle';
	activeCount--;
	idle.push(rec);
	// Never let an idle worker keep the process alive.
	worker.unref();
	armIdleTimer(rec);
	maybeResolveClose();
}

/**
 * Permanently discard a worker (timeout, crash, idle TTL). Safe to call for a
 * worker that has already died or was already destroyed.
 */
export function destroy(worker: Worker, reason?: string): void {
	void reason; // diagnostics hook; kept for call-site readability
	const rec = records.get(worker);
	if (rec) {
		if (rec.idleTimer) clearTimeout(rec.idleTimer);
		records.delete(worker);
		removeFromIdle(rec);
		if (rec.state === 'active') activeCount--;
		rec.state = 'dead';
	}
	worker.removeAllListeners();
	void worker.terminate();
	maybeResolveClose();
	ensureCapacityForWaiters();
}

/**
 * Diagnostics: cumulative creation/reuse counters plus current pool occupancy.
 * Intended for observability and tests, not for control flow.
 */
export function poolStats(): PoolStats {
	return {
		created: createdCount,
		reused: reusedCount,
		idle: idle.length,
		active: activeCount,
		size: POOL_SIZE,
		closed
	};
}

/**
 * Free idle workers and mark the pool closed. In-flight checkouts are drained:
 * their workers are discarded as they are released, and the returned promise
 * resolves once none remain. Because workers are created lazily, a later
 * `acquire()` simply reopens the pool, so the API stays usable after closing.
 * Idempotent.
 */
export function closePool(): Promise<void> {
	closed = true;
	for (const rec of [...idle]) {
		destroy(rec.worker);
	}
	idle.length = 0;
	maybeResolveClose();
	if (activeCount === 0 && records.size === 0) return Promise.resolve();
	return new Promise<void>((resolve) => {
		closeResolvers.push(resolve);
	});
}

/**
 * Typed wrapper for a `generate` request. On success resolves with both the
 * module's result and the mutated scratch state the worker posted back.
 */
export async function runGenerateInWorker(request: SandboxRequest): Promise<GenerateResponse> {
	const raw = (await runInWorker({ ...request, kind: 'generate' })) as {
		result: unknown;
		state: GenerateState;
	};
	return { result: raw.result, state: raw.state ?? {} };
}

/**
 * Run one sandbox request on a pooled worker. Adds per-checkout listeners and
 * always removes them; a fresh vm context is created inside the worker per
 * message. The worker is released on a normal response and destroyed on timeout,
 * error, or unexpected exit (a runaway/broken worker must not be reused).
 *
 * For `kind: 'generate'` the resolved value is the wrapper shape
 * `{ result, state }`; for `kind: 'mark'` it is the bare result. Prefer
 * `runGenerateInWorker` for the typed generate shape.
 */
export function runInWorker(request: SandboxRequest): Promise<unknown> {
	const payload = {
		kind: request.kind,
		source: request.source,
		normalizeLatexSource: NORMALIZE_LATEX_SOURCE,
		seed: request.seed,
		questionSeed: request.questionSeed,
		answer: request.answer,
		state: request.state ?? {},
		timeoutMs: DEFAULT_TIMEOUT_MS
	};
	return acquire().then(
		(worker) =>
			new Promise<unknown>((resolve, reject) => {
				let settled = false;
				let watchdog: NodeJS.Timeout | undefined;

				const cleanup = (): void => {
					worker.off('message', onMessage);
					worker.off('error', onError);
					worker.off('exit', onExit);
					if (watchdog) {
						clearTimeout(watchdog);
						watchdog = undefined;
					}
				};
				const settle = (fn: () => void): void => {
					if (settled) return;
					settled = true;
					cleanup();
					fn();
				};
				const succeed = (result: unknown, state: unknown): void => {
					settle(() => {
						release(worker);
						// Generate carries the round-tripped scratch state back; mark
						// resolves with the bare result.
						resolve(request.kind === 'generate' ? { result, state: state ?? {} } : result);
					});
				};
				const fail = (error: Error, discardWorker: boolean): void => {
					settle(() => {
						if (discardWorker) destroy(worker);
						else release(worker);
						reject(error);
					});
				};
				const armWatchdog = (ms: number): void => {
					if (watchdog) clearTimeout(watchdog);
					watchdog = setTimeout(() => {
						fail(new Error('question module timed out'), true);
					}, ms);
				};

				function onMessage(msg: WorkerResponse): void {
					// Interim message: mathjs is loading. Extend the deadline rather
					// than treating this as the result.
					if (msg && msg.loadingMath) {
						armWatchdog(DEFAULT_TIMEOUT_MS + WATCHDOG_GRACE_MS + MATHJS_LOAD_GRACE_MS);
						return;
					}
					if (msg && msg.ok) succeed(msg.result, msg.state);
					else fail(new Error((msg && msg.error) || 'question module error'), false);
				}
				function onError(error: unknown): void {
					fail(error instanceof Error ? error : new Error(String(error)), true);
				}
				function onExit(): void {
					if (!settled) fail(new Error('question module worker exited unexpectedly'), true);
				}

				worker.on('message', onMessage);
				worker.on('error', onError);
				worker.on('exit', onExit);
				armWatchdog(DEFAULT_TIMEOUT_MS + WATCHDOG_GRACE_MS);
				worker.postMessage(payload);
			})
	);
}
