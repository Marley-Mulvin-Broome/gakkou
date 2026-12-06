import { describe, it, expect, afterAll } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateQuestion, markAnswer, closePool } from './sandbox';

// Unit tests for the MATH1231 Lab Test 1 practice question types (trig/hyperbolic
// substitution, product-to-sum, trig powers, reduction, definitions, subspaces).
// Each module.js is loaded FROM ITS REAL PATH via the sandbox, exactly as the
// server does at runtime. Answers are derived from the generated seed (or from
// the mark `solution`) so the tests stay deterministic despite random generation.
//
// The practice root is <repo>/practice, i.e. two levels above this test file
// (gakkou-core/src/lib/practice -> repo root) then into practice/.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PRACTICE_ROOT = path.resolve(HERE, '../../../../practice');
const QT = (id: string) => path.join(PRACTICE_ROOT, 'question-types', id, 'module.js');

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);

afterAll(async () => {
	await closePool();
});

function stripMath(solution: string): string {
	const inner = solution.replace(/^\$/, '').replace(/\$$/, '');
	return inner.split(' = ').pop() as string;
}

// The pascals-expansion expected polynomial, mirrored in the test from the
// Pascal-row constants so the expression types can be verified from the seed.
const PASCAL: number[][] = [
	[1],
	[1, 1],
	[1, 2, 1],
	[1, 3, 3, 1],
	[1, 4, 6, 4, 1],
	[1, 5, 10, 10, 5, 1]
];

function expansionFor(k: number): string {
	const row = PASCAL[k];
	const terms: string[] = [];
	for (let j = 0; j <= k; j++) {
		const coef = (j % 2 === 0 ? 1 : -1) * row[j];
		const pow = 2 * j;
		const coefStr = coef === 1 && pow !== 0 ? '' : coef === -1 && pow !== 0 ? '-' : `${coef}`;
		const uTerm = pow === 0 ? '' : pow === 1 ? 'u' : `u^${pow}`;
		terms.push(coefStr + uTerm);
	}
	return terms.join(' + ').replace(/\+ -/g, '- ');
}

function expectedForResult(type: string, m: number, n: number): string {
	const dmnD = 2 * (m - n);
	const plusD = 2 * (m + n);
	if (type === 'ss') {
		return `sin((${m} - ${n})*x)/(${dmnD}) - sin((${m} + ${n})*x)/(${plusD})`;
	}
	if (type === 'sc') {
		return `-cos((${m} - ${n})*x)/(${dmnD}) - cos((${m} + ${n})*x)/(${plusD})`;
	}
	return `sin((${m} - ${n})*x)/(${dmnD}) + sin((${m} + ${n})*x)/(${plusD})`;
}

const PAIR_TYPES = ['ss', 'sc', 'cc'];

describe('multiple-choice types mark the correct index and reject wrong ones', () => {
	const MC_TYPES = [
		'substitution-choice',
		'product-to-sum-identity',
		'trig-substitution-method',
		'reduction-direction',
		'definition-choice',
		'subspace-monotonic',
		'polynomial-independence'
	];

	for (const id of MC_TYPES) {
		it(`${id}: four unique options, correct index accepted`, async () => {
			const modulePath = QT(id);
			for (const seed of SEEDS) {
				const q = await generateQuestion(modulePath, seed);
				expect(typeof q.prompt).toBe('string');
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

				const right = await markAnswer(modulePath, q.seed, data.correctIndex);
				expect(right.correct).toBe(true);

				for (let i = 0; i < 4; i++) {
					if (i === data.correctIndex) continue;
					expect((await markAnswer(modulePath, q.seed, i)).correct).toBe(false);
				}
				expect((await markAnswer(modulePath, q.seed, null)).correct).toBe(false);
			}
		}, 60_000);
	}
});

describe('expression types mark the derived answer correct', () => {
	it('pascals-expansion accepts the programmatic expansion', async () => {
		const modulePath = QT('pascals-expansion');
		for (const seed of SEEDS) {
			const q = await generateQuestion(modulePath, seed);
			expect(q.prompt.length).toBeGreaterThan(0);
			const data = JSON.parse(q.seed) as { k: number };
			const expected = expansionFor(data.k);

			expect((await markAnswer(modulePath, q.seed, expected)).correct).toBe(true);
			// A wrong variant is rejected.
			expect((await markAnswer(modulePath, q.seed, `${expected} + 1`)).correct).toBe(false);
		}
	}, 60_000);

	it('trig-antiderivative accepts the sign-correct 1/k antiderivative', async () => {
		const modulePath = QT('trig-antiderivative');
		for (const seed of SEEDS) {
			const q = await generateQuestion(modulePath, seed);
			expect(q.prompt.length).toBeGreaterThan(0);
			const data = JSON.parse(q.seed) as { fn: string; k: number };
			const expected =
				data.fn === 'cos'
					? `(1/${data.k})*sin(${data.k}*x)`
					: `-(1/${data.k})*cos(${data.k}*x)`;

			expect((await markAnswer(modulePath, q.seed, expected)).correct).toBe(true);

			// The common slips: wrong sign, and missing 1/k.
			const flipped =
				data.fn === 'cos'
					? `-(1/${data.k})*sin(${data.k}*x)`
					: `(1/${data.k})*cos(${data.k}*x)`;
			expect((await markAnswer(modulePath, q.seed, flipped)).correct).toBe(false);
			// Wrong coefficient (only meaningful when k != 1, since 1/k = 1 then).
			if (data.k !== 1) {
				const noCoeff = data.fn === 'cos' ? `sin(${data.k}*x)` : `cos(${data.k}*x)`;
				expect((await markAnswer(modulePath, q.seed, noCoeff)).correct).toBe(false);
			}
		}
	}, 60_000);

	it('product-to-sum-result accepts the hand-rolled antiderivative', async () => {
		const modulePath = QT('product-to-sum-result');
		for (const seed of SEEDS) {
			const q = await generateQuestion(modulePath, seed);
			expect(q.prompt.length).toBeGreaterThan(0);
			const data = JSON.parse(q.seed) as { pairIdx: number; m: number; n: number };
			const type = PAIR_TYPES[data.pairIdx];
			const expected = expectedForResult(type, data.m, data.n);

			expect((await markAnswer(modulePath, q.seed, expected)).correct).toBe(true);

			// A wrong variant (extra constant) is rejected.
			expect((await markAnswer(modulePath, q.seed, `${expected} + 1`)).correct).toBe(false);
		}
	}, 60_000);
});

describe('stateless generation is reproducible', () => {
	const ALL_TYPES = [
		'substitution-choice',
		'product-to-sum-identity',
		'product-to-sum-result',
		'trig-antiderivative',
		'trig-substitution-method',
		'pascals-expansion',
		'reduction-direction',
		'definition-choice',
		'subspace-monotonic',
		'polynomial-independence'
	];

	for (const id of ALL_TYPES) {
		it(`${id}: same seed yields the same question`, async () => {
			const modulePath = QT(id);
			const first = await generateQuestion(modulePath, 7);
			const second = await generateQuestion(modulePath, 7);
			expect(second.prompt).toBe(first.prompt);
			expect(second.seed).toBe(first.seed);
		}, 60_000);
	}
});
