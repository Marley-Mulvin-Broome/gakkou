import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { promises as fsp } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { generateQuestion, markAnswer, closePool, poolStats } from './sandbox';

// Temporary fixture question modules. Written to a temp dir on disk because
// generateQuestion/markAnswer read the module source by path. The sandbox is
// given the path; the fixtures exercise mathjs (`math`) and the no-Node-globals
// guarantee.
let dir: string;

async function writeModule(name: string, source: string): Promise<string> {
	const file = path.join(dir, name);
	await fsp.writeFile(file, source, 'utf8');
	return file;
}

beforeAll(async () => {
	dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'gakkou-sandbox-'));
});

afterAll(async () => {
	// Free pooled workers so vitest can exit cleanly.
	await closePool();
	if (dir) await fsp.rm(dir, { recursive: true, force: true });
});

describe('practice sandbox + mathjs', () => {
	it('generateQuestion returns a valid { prompt, seed }', async () => {
		const modulePath = await writeModule(
			'gen.js',
			`export function generate(rng) {
				const n = rng.int(2, 9);
				return { prompt: 'Differentiate x^' + n, seed: JSON.stringify({ n }) };
			}`
		);

		const q = await generateQuestion(modulePath, 42);
		expect(typeof q.prompt).toBe('string');
		expect(q.prompt.length).toBeGreaterThan(0);
		expect(typeof q.seed).toBe('string');
		const { n } = JSON.parse(q.seed) as { n: number };
		expect(n).toBeGreaterThanOrEqual(2);
		expect(n).toBeLessThanOrEqual(9);
	});

	it('threads per-run state so repeated generates avoid repeats', async () => {
		const modulePath = await writeModule(
			'gen-state.js',
			`export function generate(rng, state) {
				state.seen = state.seen || [];
				let k;
				do { k = rng.int(1, 5); } while (state.seen.includes(k));
				state.seen.push(k);
				return { prompt: 'q' + k, seed: JSON.stringify({ k }) };
			}`
		);

		const prompts: string[] = [];
		let state: Record<string, unknown> = {};
		for (let i = 0; i < 5; i++) {
			// Same numeric seed every call: distinctness can only come from state.
			const q = await generateQuestion(modulePath, 1, { state });
			prompts.push(q.prompt);
			expect(q.state).toBeDefined();
			state = q.state ?? {};
			// JSON-plain: deep-equals its own JSON round-trip.
			expect(q.state).toEqual(JSON.parse(JSON.stringify(q.state)));
		}
		expect(new Set(prompts).size).toBe(5);

		// A fresh (no-state) call is allowed to repeat.
		const first = await generateQuestion(modulePath, 7);
		const again = await generateQuestion(modulePath, 7);
		expect(first.prompt).toBe(again.prompt);
	});

	it('exposes mathjs as `math` (math.evaluate works inside the vm)', async () => {
		const modulePath = await writeModule(
			'math-available.js',
			`export function mark(seed, answer) {
				const two = math.evaluate('1 + 1');
				const correct = two === 2 && math.simplify('2*x + 3*x').toString() === '5 * x';
				return { correct, marks: correct ? 1 : 0, maxMarks: 1 };
			}`
		);

		const result = await markAnswer(modulePath, 'seed', 'anything');
		expect(result.correct).toBe(true);
		expect(result.marks).toBe(1);
		expect(result.maxMarks).toBe(1);
	});

	it('exposes normalizeLatex as a global inside the vm', async () => {
		const modulePath = await writeModule(
			'normalize.js',
			`export function mark(seed, answer) {
				const normalized = normalizeLatex(String(answer));
				const correct = normalized === '((24x^3)/(1))';
				return { correct, marks: correct ? 1 : 0, maxMarks: 1, solution: normalized };
			}`
		);

		const result = await markAnswer(modulePath, 'seed', '\\frac{24x^3}{1}');
		expect(result.correct).toBe(true);
		expect(result.solution).toBe('((24x^3)/(1))');
	});

	it('marks algebraically-equivalent forms correct and inequivalent ones incorrect', async () => {
		const modulePath = await writeModule(
			'equiv.js',
			`function equivalent(user, expected) {
				try {
					return math.simplify('(' + expected + ') - (' + user + ')').toString() === '0';
				} catch {
					return false;
				}
			}
			export function mark(seed, answer) {
				const correct = equivalent(String(answer ?? ''), '24x^3');
				return { correct, marks: correct ? 1 : 0, maxMarks: 1 };
			}`
		);

		for (const good of ['24x^3', '24*x^3', '24 x^3', '12*2x^3', 'x^3*24', '(12*2)x^3']) {
			const result = await markAnswer(modulePath, 'seed', good);
			expect(result.correct, `expected '${good}' to be correct`).toBe(true);
		}

		for (const bad of ['x', '24x^4', '24x^2', '', 'not a number']) {
			const result = await markAnswer(modulePath, 'seed', bad);
			expect(result.correct, `expected '${bad}' to be incorrect`).toBe(false);
		}
	}, 30_000);

	it('keeps Node globals unreachable from module code', async () => {
		const modulePath = await writeModule(
			'no-globals.js',
			`export function generate(rng) {
				return {
					prompt: JSON.stringify({
						require: typeof require,
						process: typeof process,
						Buffer: typeof Buffer,
						global: typeof global,
						globalThis: typeof globalThis
					}),
					seed: 'x'
				};
			}`
		);

		const q = await generateQuestion(modulePath, 1);
		const types = JSON.parse(q.prompt) as Record<string, string>;
		expect(types.require).toBe('undefined');
		expect(types.process).toBe('undefined');
		expect(types.Buffer).toBe('undefined');
		// `global` is not defined in the vm context; `globalThis` is the vm's own
		// global object (a vm built-in), which does not expose Node globals.
		expect(types.global).toBe('undefined');
	});

	it('still times out a module that infinite-loops', async () => {
		const modulePath = await writeModule(
			'loop.js',
			`export function generate(rng) {
				while (true) {}
				return { prompt: '', seed: '' };
			}`
		);

		await expect(generateQuestion(modulePath, 1)).rejects.toThrow(/timed out/);
	}, 10_000);

	it('rejects when the module lacks the requested export', async () => {
		const modulePath = await writeModule(
			'missing.js',
			`export function generate(rng) { return { prompt: 'p', seed: 's' }; }`
		);
		await expect(markAnswer(modulePath, 's', 'a')).rejects.toThrow(/does not export mark/);
	});
});

describe('sandbox worker pool', () => {
	it('reuses a warm worker so mathjs namespace mutations persist across calls', async () => {
		// This mathjs v14 build does not expose `math.import` as an own export
		// (the namespace returned by `require('mathjs')` is the function/constant
		// surface, not a `create()` instance). The namespace is still extensible,
		// so a direct namespace mutation is the equivalent probe: if a warm worker
		// is reused, the second call observes the mutation the first call made.
		const modulePath = await writeModule(
			'pool-warm.js',
			`export function mark(seed, answer) {
				if (String(answer) === 'install') {
					math.__POOL_PROBE__ = 123;
					return { correct: true, marks: 1, maxMarks: 1, solution: 'installed' };
				}
				const seen = typeof math.__POOL_PROBE__;
				return { correct: seen === 'number', marks: seen === 'number' ? 1 : 0, maxMarks: 1, solution: seen };
			}`
		);

		const before = poolStats();
		const first = await markAnswer(modulePath, 'seed', 'install');
		expect(first.correct).toBe(true);

		const second = await markAnswer(modulePath, 'seed', 'check');
		// The same worker handled both calls, so the mutated `math` is still warm.
		expect(second.correct).toBe(true);
		expect(second.solution).toBe('number');

		const after = poolStats();
		expect(after.reused - before.reused).toBeGreaterThanOrEqual(1);
	});

	it('gives every request a fresh vm context (module top-level state does not leak)', async () => {
		const modulePath = await writeModule(
			'pool-fresh.js',
			`const marker = (globalThis.__n = (globalThis.__n || 0) + 1);
			export function mark(seed, answer) {
				return { correct: marker === 1, marks: marker === 1 ? 1 : 0, maxMarks: 1, solution: String(marker) };
			}`
		);

		for (let i = 0; i < 3; i++) {
			const result = await markAnswer(modulePath, 'seed', 'x');
			expect(result.correct, `call ${i} expected a fresh context`).toBe(true);
			expect(result.solution).toBe('1');
		}
	});

	it('serves concurrent requests with a bounded number of workers', async () => {
		const modulePath = await writeModule(
			'pool-concurrent.js',
			`export function generate(rng) {
				return { prompt: 'q' + rng.int(1, 100), seed: 's' };
			}`
		);

		const before = poolStats();
		const cap = before.size;
		const results = await Promise.all(
			Array.from({ length: 8 }, (_, i) => generateQuestion(modulePath, i + 1))
		);
		for (const q of results) {
			expect(q.prompt.startsWith('q')).toBe(true);
		}

		const after = poolStats();
		// The burst may spawn at most the pool cap (it may also reuse a warm
		// worker, in which case fewer are created).
		expect(after.created - before.created).toBeLessThanOrEqual(cap);
		expect(after.created - before.created).toBeGreaterThanOrEqual(1);
	});

	it('does not poison the pool when a worker is destroyed by a timeout', async () => {
		const modulePath = await writeModule(
			'pool-timeout.js',
			`export function mark(seed, answer) {
				if (String(answer) === 'loop') {
					while (true) {}
				}
				return { correct: true, marks: 1, maxMarks: 1 };
			}`
		);

		// Start from an empty pool so the replacement after the timeout must be
		// freshly spawned (rather than silently borrowed from the idle set).
		await closePool();
		const before = poolStats();

		await expect(markAnswer(modulePath, 'seed', 'loop')).rejects.toThrow(/timed out/);
		expect(poolStats().active).toBe(0);

		// A destroyed worker must not be handed out again; the pool lazily
		// replaces it so the next request succeeds.
		const result = await markAnswer(modulePath, 'seed', 'ok');
		expect(result.correct).toBe(true);
		const after = poolStats();
		expect(after.created - before.created).toBeGreaterThanOrEqual(2);
	}, 15_000);

	it('closePool is idempotent and the pool reopens lazily afterwards', async () => {
		const modulePath = await writeModule(
			'pool-close.js',
			`export function generate(rng) { return { prompt: 'p', seed: 's' }; }`
		);

		await closePool();
		await closePool();
		expect(poolStats().closed).toBe(true);
		expect(poolStats().idle).toBe(0);

		// The API remains usable: the next acquire lazily creates a worker.
		const q = await generateQuestion(modulePath, 7);
		expect(q.prompt).toBe('p');
		expect(poolStats().closed).toBe(false);
	});
});
