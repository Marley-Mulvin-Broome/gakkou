import { describe, it, expect, afterAll } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateQuestion, markAnswer, closePool } from './sandbox';

// Unit tests for the MATH1231 Lab Test 2 practice question types (separable
// ODEs, exact ODEs, particular solutions, Taylor coefficients, basis/dimension,
// rank/nullity, eigenvalues, diagonalisation). Each module.js is loaded FROM ITS
// REAL PATH via the sandbox, exactly as the server does at runtime. Answers are
// derived from the generated seed so the tests stay deterministic.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PRACTICE_ROOT = path.resolve(HERE, '../../../../practice');
const QT = (id: string) => path.join(PRACTICE_ROOT, 'question-types', id, 'module.js');

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);

afterAll(async () => {
	await closePool();
});

// Extract the correct-option index from a multiple-choice seed.
function correctIndexFromSeed(seed: string): number {
	return JSON.parse(seed).correctIndex;
}

describe('separable-ode', () => {
	it('marks the correct option and rejects wrong ones', async () => {
		for (const s of SEEDS) {
			const q = await generateQuestion(QT('separable-ode'), s);
			const ci = correctIndexFromSeed(q.seed);
			const good = await markAnswer(QT('separable-ode'), q.seed, ci);
			expect(good.correct).toBe(true);
			const bad = await markAnswer(QT('separable-ode'), q.seed, (ci + 1) % q.options!.length);
			expect(bad.correct).toBe(false);
		}
	});
});

describe('exact-ode', () => {
	it('marks the exact option correct', async () => {
		for (const s of SEEDS) {
			const q = await generateQuestion(QT('exact-ode'), s);
			const ci = correctIndexFromSeed(q.seed);
			const good = await markAnswer(QT('exact-ode'), q.seed, ci);
			expect(good.correct).toBe(true);
		}
	});
});

describe('particular-solution', () => {
	it('marks the correct y_p', async () => {
		for (const s of SEEDS) {
			const q = await generateQuestion(QT('particular-solution'), s);
			const ci = correctIndexFromSeed(q.seed);
			const good = await markAnswer(QT('particular-solution'), q.seed, ci);
			expect(good.correct).toBe(true);
		}
	});
});

describe('taylor-coefficient', () => {
	it('accepts the exact coefficient from the seed', async () => {
		for (const s of SEEDS) {
			const q = await generateQuestion(QT('taylor-coefficient'), s);
			const { num, den } = JSON.parse(q.seed);
			const good = await markAnswer(QT('taylor-coefficient'), q.seed, `${num}/${den}`);
			expect(good.correct).toBe(true);
		}
	});
});

describe('basis-dimension', () => {
	it('marks the correct dimension/basis', async () => {
		for (const s of SEEDS) {
			const q = await generateQuestion(QT('basis-dimension'), s);
			const ci = correctIndexFromSeed(q.seed);
			const good = await markAnswer(QT('basis-dimension'), q.seed, ci);
			expect(good.correct).toBe(true);
		}
	});
});

describe('rank-nullity', () => {
	it('marks the correct rank/nullity', async () => {
		for (const s of SEEDS) {
			const q = await generateQuestion(QT('rank-nullity'), s);
			const ci = correctIndexFromSeed(q.seed);
			const good = await markAnswer(QT('rank-nullity'), q.seed, ci);
			expect(good.correct).toBe(true);
		}
	});
});

describe('eigenvalue', () => {
	it('marks the correct eigenvalues', async () => {
		for (const s of SEEDS) {
			const q = await generateQuestion(QT('eigenvalue'), s);
			const ci = correctIndexFromSeed(q.seed);
			const good = await markAnswer(QT('eigenvalue'), q.seed, ci);
			expect(good.correct).toBe(true);
		}
	});
});

describe('diagonalise', () => {
	it('marks the correct M and D', async () => {
		for (const s of SEEDS) {
			const q = await generateQuestion(QT('diagonalise'), s);
			const ci = correctIndexFromSeed(q.seed);
			const good = await markAnswer(QT('diagonalise'), q.seed, ci);
			expect(good.correct).toBe(true);
		}
	});
});
