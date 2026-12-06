import { describe, it, expect, afterAll } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateQuestion, markAnswer, closePool } from './sandbox';
import { mixSeed } from './runSeed';
import type { GenerateState } from './questionTypes';

// Unit tests for the random-derivative practice question type
// (`a x^n` with n in [2, 9] and a in [1, 12]). The module.js is loaded FROM ITS
// REAL PATH via the sandbox, exactly as the server does at runtime. Answers are
// derived from the generated seed `{ a, n }` so the tests stay deterministic
// despite random generation.
//
// The practice root is <repo>/practice, i.e. two levels above this test file
// (gakkou-core/src/lib/practice -> repo root) then into practice/.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PRACTICE_ROOT = path.resolve(HERE, '../../../../practice');
const QT = (id: string) => path.join(PRACTICE_ROOT, 'question-types', id, 'module.js');

const MODULE_PATH = QT('random-derivative');

// A seed range large enough to exercise many random shapes.
const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);

afterAll(async () => {
	await closePool();
});

// The expected derivative string the module's `mark` is built to accept:
// d/dx (a x^n) = a*n x^(n-1).
function expectedDerivative(a: number, n: number): string {
	const coeff = a * n;
	const pow = n - 1;
	if (pow === 0) return String(coeff);
	if (pow === 1) return `${coeff}x`;
	return `${coeff}x^${pow}`;
}

// Equivalent spellings of the same expression that mathjs should simplify to
// zero against the expected one.
function variantsOf(expected: string): string[] {
	return [
		expected,
		expected.replace(/\s+/g, ''),
		`(${expected})`,
		`0 + ${expected}`,
		`(2)*(${expected})/2`
	];
}

function identityOf(seedJson: string): string {
	const data = JSON.parse(seedJson) as { a: number; n: number };
	return `${data.a}x^${data.n}`;
}

describe('QT random-derivative (expression)', () => {
	it('preserves existing behavior: valid prompt/seed and correct marking', async () => {
		for (const seed of SEEDS) {
			const q = await generateQuestion(MODULE_PATH, seed);
			expect(typeof q.prompt).toBe('string');
			expect(q.prompt).toContain('\\frac{d}{dx}');

			const data = JSON.parse(q.seed) as { a: number; n: number };
			expect(Number.isInteger(data.a)).toBe(true);
			expect(Number.isInteger(data.n)).toBe(true);
			expect(data.n).toBeGreaterThanOrEqual(2);
			expect(data.n).toBeLessThanOrEqual(9);
			expect(data.a).toBeGreaterThanOrEqual(1);
			expect(data.a).toBeLessThanOrEqual(12);

			const expected = expectedDerivative(data.a, data.n);
			for (const good of variantsOf(expected)) {
				const m = await markAnswer(MODULE_PATH, q.seed, good);
				expect(m.correct, `seed ${seed}: '${good}' should be correct`).toBe(true);
				expect(m.marks).toBe(1);
				expect(m.maxMarks).toBe(1);
			}
			for (const bad of ['0', 'x', `${expected} + 1`]) {
				const m = await markAnswer(MODULE_PATH, q.seed, bad);
				expect(m.correct, `seed ${seed}: '${bad}' should be incorrect`).toBe(false);
			}
		}
	}, 60_000);

	it('never repeats a monomial within a run (12 draws, pool of 96)', async () => {
		const runSeed = 4242;
		let state: GenerateState = {};
		const identities: string[] = [];
		for (let i = 0; i < 12; i++) {
			const q = await generateQuestion(MODULE_PATH, mixSeed(runSeed, i), { state });
			identities.push(identityOf(q.seed));
			state = q.state ?? {};
		}
		// A 12-draw run must yield 12 distinct questions (pool is 96, so this is
		// comfortable and proves the dedup guarantee).
		expect(identities).toHaveLength(12);
		expect(new Set(identities).size).toBe(12);
	}, 60_000);

	it('produces different identity sequences for different run seeds', async () => {
		const seq = async (runSeed: number): Promise<string[]> => {
			let state: GenerateState = {};
			const out: string[] = [];
			for (let i = 0; i < 12; i++) {
				const q = await generateQuestion(MODULE_PATH, mixSeed(runSeed, i), { state });
				out.push(identityOf(q.seed));
				state = q.state ?? {};
			}
			return out;
		};
		const a = await seq(4242);
		const b = await seq(9001);
		expect(a).not.toEqual(b);
	}, 60_000);

	it('is backward compatible with stateless generateQuestion calls', async () => {
		const q1 = await generateQuestion(MODULE_PATH, 7);
		const q2 = await generateQuestion(MODULE_PATH, 7);
		expect(q1.prompt).toBe(q2.prompt);
		expect(q1.seed).toBe(q2.seed);
	}, 60_000);
});
