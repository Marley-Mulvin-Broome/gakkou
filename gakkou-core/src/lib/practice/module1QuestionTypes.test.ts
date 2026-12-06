import { describe, it, expect, afterAll } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateQuestion, markAnswer, closePool } from './sandbox';
import { mixSeed } from './runSeed';

// Unit tests for the MATH1231 Calculus Module 1 practice question types
// (multivariable differentiation). Each module.js is loaded FROM ITS REAL PATH
// via the sandbox, exactly as the server does at runtime. Answers are derived
// from the generated seed (or from the mark `solution`) so the tests stay
// deterministic despite random generation.
//
// The practice root is <repo>/practice, i.e. two levels above this test file
// (gakkou-core/src/lib/practice -> repo root) then into practice/.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PRACTICE_ROOT = path.resolve(HERE, '../../../../practice');
const QT = (id: string) => path.join(PRACTICE_ROOT, 'question-types', id, 'module.js');

// A seed range large enough to exercise many random shapes per type.
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

afterAll(async () => {
	await closePool();
});

function variantsOf(expected: string): string[] {
	return [
		expected,
		expected.replace(/\s+/g, ''),
		`(${expected})`,
		`0 + ${expected}`,
		`(2)*(${expected})/2`
	];
}

// Strip the `$…$` delimiters and any leading "<lhs> = " from a solution so it
// can be re-used as an expression string for the expression-answer types.
function stripMath(solution: string): string {
	const inner = solution.replace(/^\$/, '').replace(/\$$/, '');
	return inner.split(' = ').pop() as string;
}

// Wrap an expression string as LaTeX the way a student might type it. Exercises
// the normalizeLatex path in the expression question types: exponent braces,
// \left…\right delimiters and a \frac{…}{1} wrapper (identity).
function latexVariantsOf(expected: string): string[] {
	const braced = expected.replace(/\^(-?\d+)/g, '^{$1}');
	return [
		`\\left(${braced}\\right)`,
		`\\frac{${braced}}{1}`,
		`{${expected}}`
	];
}

describe('QT expression types accept LaTeX answers (normalizeLatex)', () => {
	it('partial-derivative accepts LaTeX forms of the correct answer', async () => {
		const modulePath = QT('partial-derivative');
		for (const seed of SEEDS) {
			const q = await generateQuestion(modulePath, seed);
			const probe = await markAnswer(modulePath, q.seed, 'x');
			const expected = stripMath(probe.solution as string);

			for (const good of latexVariantsOf(expected)) {
				const m = await markAnswer(modulePath, q.seed, good);
				expect(m.correct, `seed ${seed}: '${good}' should be correct`).toBe(true);
			}
			// A wrong LaTeX answer is still incorrect.
			expect((await markAnswer(modulePath, q.seed, `\\frac{${expected}+1}{1}`)).correct).toBe(
				false
			);
		}
	}, 60_000);

	it('chain-rule accepts LaTeX forms of the correct t-monomial', async () => {
		const modulePath = QT('chain-rule');
		for (const seed of SEEDS) {
			const q = await generateQuestion(modulePath, seed);
			const data = JSON.parse(q.seed) as { a: number; p: number; q: number; r: number; s: number };
			const total = data.p * data.r + data.q * data.s;
			const expected = `${data.a * total} t^${total - 1}`;

			for (const good of latexVariantsOf(expected)) {
				const m = await markAnswer(modulePath, q.seed, good);
				expect(m.correct, `seed ${seed}: '${good}' should be correct`).toBe(true);
			}
			expect((await markAnswer(modulePath, q.seed, `\\frac{${expected}+1}{1}`)).correct).toBe(
				false
			);
		}
	}, 60_000);
});

describe('QT partial-derivative (expression)', () => {
	it('generates a valid question and marks equivalent forms', async () => {
		const modulePath = QT('partial-derivative');
		for (const seed of SEEDS) {
			const q = await generateQuestion(modulePath, seed);
			expect(typeof q.prompt).toBe('string');
			expect(q.prompt.length).toBeGreaterThan(0);
			expect(q.prompt).toContain('\\dfrac{\\partial f}');
			const parsed = JSON.parse(q.seed) as { f: string; var: string };
			expect(typeof parsed.f).toBe('string');
			expect(['x', 'y']).toContain(parsed.var);

			// Correct answer is derivable from the seed alone.
			const result = await markAnswer(modulePath, q.seed, 'x'); // probe
			expect(result.solution).toBeDefined();
			const expected = stripMath(result.solution as string);

			for (const good of variantsOf(expected)) {
				const m = await markAnswer(modulePath, q.seed, good);
				expect(m.correct, `seed ${seed}: '${good}' should be correct`).toBe(true);
				expect(m.marks).toBe(1);
			}
			for (const bad of ['0', 'x', `${expected} + 1`]) {
				const m = await markAnswer(modulePath, q.seed, bad);
				expect(m.correct, `seed ${seed}: '${bad}' should be incorrect`).toBe(false);
			}
		}
	}, 60_000);
});

describe('QT partial-derivative-value (numeric)', () => {
	it('marks the exact value correct and wrong values incorrect', async () => {
		const modulePath = QT('partial-derivative-value');
		for (const seed of SEEDS) {
			const q = await generateQuestion(modulePath, seed);
			expect(q.prompt.length).toBeGreaterThan(0);
			const data = JSON.parse(q.seed) as {
				a: number;
				m: number;
				n: number;
				x0: number;
				y0: number;
				var: string;
			};
			// Recompute the expected partial from the seed in the test.
			const expected =
				data.var === 'x'
					? data.a * data.m * data.x0 ** (data.m - 1) * data.y0 ** data.n
					: data.a * data.n * data.x0 ** data.m * data.y0 ** (data.n - 1);
			expect(Number.isInteger(expected)).toBe(true);

			expect((await markAnswer(modulePath, q.seed, expected)).correct).toBe(true);
			expect((await markAnswer(modulePath, q.seed, expected + 3)).correct).toBe(false);
			expect((await markAnswer(modulePath, q.seed, null)).correct).toBe(false);
			expect((await markAnswer(modulePath, q.seed, 'not a number')).correct).toBe(false);
		}
	}, 60_000);
});

describe('QT normal-vector (multiple-choice)', () => {
	it('offers four unique options and accepts only the correct index', async () => {
		const modulePath = QT('normal-vector');
		for (const seed of SEEDS) {
			const q = await generateQuestion(modulePath, seed);
			expect(q.prompt.length).toBeGreaterThan(0);
			expect(Array.isArray(q.options)).toBe(true);
			expect(q.options).toHaveLength(4);

			const texts = q.options!.map((o) => o.text);
			expect(new Set(texts).size).toBe(4);
			for (const t of texts) expect(t.length).toBeGreaterThan(0);

			const data = JSON.parse(q.seed) as {
				options: Array<{ text: string }>;
				correctIndex: number;
			};
			expect(data.options.map((o) => o.text)).toEqual(texts);
			expect(data.correctIndex).toBeGreaterThanOrEqual(0);
			expect(data.correctIndex).toBeLessThan(4);

			// The correct index marks correct and returns the correct solution.
			const right = await markAnswer(modulePath, q.seed, data.correctIndex);
			expect(right.correct).toBe(true);
			expect(right.solution).toBe(texts[data.correctIndex]);

			// Every other index is incorrect.
			for (let i = 0; i < 4; i++) {
				if (i === data.correctIndex) continue;
				expect((await markAnswer(modulePath, q.seed, i)).correct).toBe(false);
			}
			expect((await markAnswer(modulePath, q.seed, null)).correct).toBe(false);
		}
	}, 60_000);
});

describe('QT error-estimate (numeric)', () => {
	it('marks the tangent-plane estimate correct within tolerance', async () => {
		const modulePath = QT('error-estimate');
		for (const seed of SEEDS) {
			const q = await generateQuestion(modulePath, seed);
			expect(q.prompt.length).toBeGreaterThan(0);
			const data = JSON.parse(q.seed) as {
				a: number;
				b: number;
				x0: number;
				y0: number;
				dx: number;
				dy: number;
			};
			const expected = 2 * data.a * data.x0 * data.dx + 3 * data.b * data.y0 ** 2 * data.dy;

			expect((await markAnswer(modulePath, q.seed, expected)).correct).toBe(true);
			expect((await markAnswer(modulePath, q.seed, expected + 0.5)).correct).toBe(false);
			expect((await markAnswer(modulePath, q.seed, null)).correct).toBe(false);
		}
	}, 60_000);
});

describe('QT chain-rule (expression)', () => {
	it('generates a t-only expected derivative and marks equivalent forms', async () => {
		const modulePath = QT('chain-rule');
		for (const seed of SEEDS) {
			const q = await generateQuestion(modulePath, seed);
			expect(q.prompt.length).toBeGreaterThan(0);
			expect(q.prompt).toContain('\\dfrac{dz}{dt}');
			expect(q.prompt).toContain('in terms of $t$ only');

			// Derive the expected monomial independently from the seed:
			// z = a t^(pr+qs), so dz/dt = a(pr+qs) t^(pr+qs-1).
			const data = JSON.parse(q.seed) as { a: number; p: number; q: number; r: number; s: number };
			const total = data.p * data.r + data.q * data.s;
			const expected = `${data.a * total} t^${total - 1}`;

			const m0 = await markAnswer(modulePath, q.seed, expected);
			expect(m0.correct, `seed ${seed}: expected '${expected}'`).toBe(true);
			// The published solution should agree (in t only, no x/y).
			expect(m0.solution).not.toContain('x');
			expect(m0.solution).not.toContain('y');

			for (const good of variantsOf(expected)) {
				expect((await markAnswer(modulePath, q.seed, good)).correct).toBe(true);
			}
			for (const bad of ['0', 't', `${expected} + 1`]) {
				expect((await markAnswer(modulePath, q.seed, bad)).correct).toBe(false);
			}
		}
	}, 60_000);
});

// Run-level dedup: each module remembers what it has already produced this run
// in the mutable `state` scratch object, so the same question cannot repeat
// within a run even though generation stays deterministic.
describe('calculus run-level dedup (state)', () => {
	interface IdentityCase {
		id: string;
		// Derives the question's run-level identity from its seed (or prompt, for
		// types whose seed does not carry the generating parameters).
		identity: (q: { prompt: string; seed: string }) => string;
	}

	const CASES: IdentityCase[] = [
		{
			id: 'partial-derivative',
			identity: (q) => {
				const d = JSON.parse(q.seed) as { f: string; var: string };
				return `${d.f}|${d.var}`;
			}
		},
		{
			id: 'partial-derivative-value',
			identity: (q) => {
				const d = JSON.parse(q.seed) as {
					a: number;
					m: number;
					n: number;
					x0: number;
					y0: number;
					var: string;
				};
				return `${d.a},${d.m},${d.n},${d.x0},${d.y0},${d.var}`;
			}
		},
		{
			// The normal-vector seed stores only the rendered options, not a, b, x0,
			// y0, so use the prompt (which encodes surface + point) as identity.
			id: 'normal-vector',
			identity: (q) => q.prompt
		},
		{
			id: 'error-estimate',
			identity: (q) => {
				const d = JSON.parse(q.seed) as {
					a: number;
					b: number;
					x0: number;
					y0: number;
					dx: number;
					dy: number;
				};
				return `${d.a},${d.b},${d.x0},${d.y0},${d.dx},${d.dy}`;
			}
		},
		{
			id: 'chain-rule',
			identity: (q) => {
				const d = JSON.parse(q.seed) as { a: number; p: number; q: number; r: number; s: number };
				return `${d.a},${d.p},${d.q},${d.r},${d.s}`;
			}
		}
	];

	async function identitySequence(
		modulePath: string,
		identity: (q: { prompt: string; seed: string }) => string,
		runSeed: number
	): Promise<string[]> {
		let state: Record<string, unknown> = {};
		const out: string[] = [];
		for (let i = 0; i < 10; i++) {
			const q = await generateQuestion(modulePath, mixSeed(runSeed, i), { state });
			state = q.state ?? {};
			out.push(identity(q));
		}
		return out;
	}

	for (const { id, identity } of CASES) {
		it(`${id}: produces no repeated identities within a run`, async () => {
			const modulePath = QT(id);
			const runSeed = 98765;
			let state: Record<string, unknown> = {};
			const identities: string[] = [];
			for (let i = 0; i < 10; i++) {
				const q = await generateQuestion(modulePath, mixSeed(runSeed, i), { state });
				state = q.state ?? {};
				identities.push(identity(q));
			}
			expect(new Set(identities).size).toBe(identities.length);
		}, 60_000);

		it(`${id}: different run seeds yield different identity sequences`, async () => {
			const modulePath = QT(id);
			const a = await identitySequence(modulePath, identity, 11111);
			const b = await identitySequence(modulePath, identity, 22222);
			expect(a).not.toEqual(b);
		}, 60_000);

		it(`${id}: stateless generation is reproducible`, async () => {
			const modulePath = QT(id);
			const first = await generateQuestion(modulePath, 7);
			const second = await generateQuestion(modulePath, 7);
			expect(second.prompt).toBe(first.prompt);
			expect(second.seed).toBe(first.seed);
		}, 60_000);
	}
});
