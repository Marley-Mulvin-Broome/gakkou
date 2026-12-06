import { describe, it, expect, afterAll } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateQuestion, markAnswer, closePool } from './sandbox';
import { mixSeed } from './runSeed';

// Unit tests for the MATH1231 Algebra Module 1 practice question types
// (vector-space foundations). Each module.js is loaded FROM ITS REAL PATH via
// the sandbox, exactly as the server does at runtime. Answers are derived from
// the generated seed, and the catalogs are independently re-verified from the
// seed data rather than trusted.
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

interface McData {
	options: Array<{ text: string }>;
	correctIndex: number;
	[key: string]: unknown;
}

// Independently re-evaluate a set-membership predicate over an integer vector.
// This mirrors — but is written separately from — the module's catalog so the
// test does not merely trust the implementation.
function membershipPredicate(desc: string, v: number[]): boolean {
	switch (desc) {
		case '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = 2x\\}':
			return v[1] === 2 * v[0];
		case '\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y = 0\\}':
			return v[0] + v[1] === 0;
		case '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = x^2\\}':
			return v[1] === v[0] * v[0];
		case '\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\ge 0,\\ y \\ge 0\\}':
			return v[0] >= 0 && v[1] >= 0;
		case '\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 + y^2 = 1\\}':
			return v[0] * v[0] + v[1] * v[1] === 1;
		case '\\{(x,y) \\in \\mathbb{R}^2 \\mid xy = 0\\}':
			return v[0] * v[1] === 0;
		case '\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y = 1\\}':
			return v[0] + v[1] === 1;
		case '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = x\\}':
			return v[1] === v[0];
		case '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x + y + z = 0\\}':
			return v[0] + v[1] + v[2] === 0;
		case '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = x + y\\}':
			return v[2] === v[0] + v[1];
		case '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = 2x\\}':
			return v[2] === 2 * v[0];
		case '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x = y = z\\}':
			return v[0] === v[1] && v[1] === v[2];
		case '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = -x\\}':
			return v[1] === -v[0];
		case '\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 = y^2\\}':
			return v[0] * v[0] === v[1] * v[1];
		case '\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\le 0\\}':
			return v[0] <= 0;
		case '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = 0\\}':
			return v[1] === 0;
		case '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = 2\\}':
			return v[1] === 2;
		case '\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 + y^2 \\le 1\\}':
			return v[0] * v[0] + v[1] * v[1] <= 1;
		case '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x - z = 0\\}':
			return v[0] - v[2] === 0;
		case '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid y = 0\\}':
			return v[1] === 0;
		case '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x = 2y\\}':
			return v[0] === 2 * v[1];
		case '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x \\ge 0\\}':
			return v[0] >= 0;
		default:
			throw new Error(`unknown set desc: ${desc}`);
	}
}

// Parse a rendered $\left(a,\ b\right)$ option back into integer coordinates.
function parseVec(text: string): number[] {
	const inner = text.replace(/^\$/, '').replace(/\$$/, '');
	const body = inner.replace(/^\\left\(/, '').replace(/\\right\)$/, '');
	return body
		.split(',')
		.map((s) => s.replace(/\\/g, '').trim())
		.filter((s) => s.length > 0)
		.map((s) => Number(s));
}

// Independently recompute a dimension from the seed's {kind, params}.
function expectedDimension(kind: string, params: Record<string, number>): number {
	if (kind === 'Rn') return params.n;
	if (kind === 'Pn') return params.n + 1;
	if (kind === 'Mmn') return params.m * params.n;
	throw new Error(`unknown kind ${kind}`);
}

async function expectOnlyCorrectIndexMarks(
	modulePath: string,
	q: { seed: string; options?: Array<{ text: string }> },
	data: McData
): Promise<void> {
	expect(data.options.map((o) => o.text)).toEqual(q.options!.map((o) => o.text));
	expect(data.correctIndex).toBeGreaterThanOrEqual(0);
	expect(data.correctIndex).toBeLessThan(4);

	const right = await markAnswer(modulePath, q.seed, data.correctIndex);
	expect(right.correct).toBe(true);
	expect(right.marks).toBe(1);
	expect(right.solution).toBe(data.options[data.correctIndex].text);

	for (let i = 0; i < 4; i++) {
		if (i === data.correctIndex) continue;
		expect((await markAnswer(modulePath, q.seed, i)).correct).toBe(false);
	}
	expect((await markAnswer(modulePath, q.seed, null)).correct).toBe(false);
}

describe('QT set-membership (multiple-choice)', () => {
	it('offers 4 unique options with exactly one outsider; marks only the correct index', async () => {
		const modulePath = QT('set-membership');
		for (const seed of SEEDS) {
			const q = await generateQuestion(modulePath, seed);
			expect(q.prompt.length).toBeGreaterThan(0);
			expect(q.prompt).toContain('NOT in $S');
			expect(Array.isArray(q.options)).toBe(true);
			expect(q.options).toHaveLength(4);
			const texts = q.options!.map((o) => o.text);
			expect(new Set(texts).size).toBe(4);
			for (const t of texts) expect(t.length).toBeGreaterThan(0);

			const data = JSON.parse(q.seed) as McData;
			const dim = data.dim as number;
			// Catalog re-check: exactly one rendered vector is outside the set, and
			// it is the one at correctIndex.
			const vectors = texts.map(parseVec);
			for (const v of vectors) expect(v).toHaveLength(dim);
			const inside = vectors.map((v) => membershipPredicate(data.desc as string, v));
			const outsideCount = inside.filter((b) => !b).length;
			expect(outsideCount).toBe(1);
			expect(inside[data.correctIndex]).toBe(false);
			for (let i = 0; i < 4; i++) {
				if (i === data.correctIndex) continue;
				expect(inside[i]).toBe(true);
			}

			await expectOnlyCorrectIndexMarks(modulePath, q, data);
		}
	}, 60_000);

	it('is deterministic for a repeated seed', async () => {
		const modulePath = QT('set-membership');
		const a = await generateQuestion(modulePath, 7);
		const b = await generateQuestion(modulePath, 7);
		expect(b.prompt).toBe(a.prompt);
		expect(b.seed).toBe(a.seed);
	});
});

describe('QT closure-property (multiple-choice)', () => {
	it('gives exactly one set that HAS the property, three that lack it', async () => {
		const modulePath = QT('closure-property');
		const catalog: Record<string, Record<string, boolean>> = {
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid y = 2x\\}': { closedAdd: true, closedScalar: true },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y = 0\\}': { closedAdd: true, closedScalar: true },
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x + y + z = 0\\}': { closedAdd: true, closedScalar: true },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid xy \\ge 0\\}': { closedAdd: false, closedScalar: true },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\ge 0,\\ y \\ge 0\\}': { closedAdd: true, closedScalar: false },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 + y^2 = 1\\}': { closedAdd: false, closedScalar: false },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid y = x^2\\}': { closedAdd: false, closedScalar: false },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y = 1\\}': { closedAdd: false, closedScalar: false },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\ge 0\\}': { closedAdd: true, closedScalar: false },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x = 0\\}': { closedAdd: true, closedScalar: true },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x = 1\\}': { closedAdd: false, closedScalar: false },
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = x + y\\}': { closedAdd: true, closedScalar: true },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid y = -x\\}': { closedAdd: true, closedScalar: true },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x = y\\}': { closedAdd: true, closedScalar: true },
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid y = 0\\}': { closedAdd: true, closedScalar: true },
			'\\{p \\in P_2(\\mathbb{R}) \\mid p(0) = 0\\}': { closedAdd: true, closedScalar: true },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid y \\ge 0\\}': { closedAdd: true, closedScalar: false },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y \\ge 0\\}': { closedAdd: true, closedScalar: false },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\le 0,\\ y \\le 0\\}': { closedAdd: true, closedScalar: false },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 = y^2\\}': { closedAdd: false, closedScalar: true },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid y = x^3\\}': { closedAdd: false, closedScalar: false },
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid y = 1\\}': { closedAdd: false, closedScalar: false },
			'\\{p \\in P_2(\\mathbb{R}) \\mid p(0) = 1\\}': { closedAdd: false, closedScalar: false }
		};
		for (const seed of SEEDS) {
			const q = await generateQuestion(modulePath, seed);
			expect(q.prompt.length).toBeGreaterThan(0);
			expect(Array.isArray(q.options)).toBe(true);
			expect(q.options).toHaveLength(4);
			const texts = q.options!.map((o) => o.text);
			expect(new Set(texts).size).toBe(4);

			const data = JSON.parse(q.seed) as McData;
			const propertyKey = data.propertyKey as string;
			// Independent catalog re-check.
			const hasProperty = texts.map((t) => {
				const desc = t.replace(/^\$/, '').replace(/\$$/, '');
				const entry = catalog[desc];
				expect(entry, `unknown set in option: ${desc}`).toBeDefined();
				return entry[propertyKey];
			});
			expect(hasProperty.filter(Boolean).length).toBe(1);
			expect(hasProperty[data.correctIndex]).toBe(true);

			await expectOnlyCorrectIndexMarks(modulePath, q, data);
		}
	}, 60_000);

	it('is deterministic for a repeated seed', async () => {
		const modulePath = QT('closure-property');
		const a = await generateQuestion(modulePath, 11);
		const b = await generateQuestion(modulePath, 11);
		expect(b.prompt).toBe(a.prompt);
		expect(b.seed).toBe(a.seed);
	});
});

describe('QT axiom-fail (multiple-choice)', () => {
	it('exposes four axiom labels and marks the catalog-declared failing one', async () => {
		const modulePath = QT('axiom-fail');
		const AXIOMS: Record<string, string> = {
			addition: 'Closure under addition',
			scalar: 'Closure under scalar multiplication',
			zero: 'Existence of a zero vector',
			negatives: 'Existence of negatives (additive inverses)'
		};
		const expectedAxiom: Record<string, string> = {
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x > 0\\}': 'scalar',
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 + y^2 = 1\\}': 'addition',
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y = 1\\}': 'zero',
			'\\{ax^2 + bx + c \\in P_2(\\mathbb{R}) \\mid a \\neq 0\\}': 'zero',
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\ge 0\\}': 'scalar',
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x = 1\\}': 'zero',
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid y = x^2\\}': 'addition',
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid xy \\ge 0\\}': 'addition',
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid xy = 0\\}': 'addition',
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y = 2\\}': 'zero',
			'\\{p \\in P_2(\\mathbb{R}) \\mid p(0) = 1\\}': 'zero',
			'\\{ax^2 \\in P_2(\\mathbb{R}) \\mid a \\ge 0\\}': 'scalar',
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\le 0\\}': 'scalar',
			'\\{ax^2 + bx + c \\in P_2(\\mathbb{R}) \\mid a = 1\\}': 'zero',
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x = 2\\}': 'zero',
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 + y^2 \\le 1\\}': 'scalar',
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid y = x^3\\}': 'addition',
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 + y^2 = 4\\}': 'addition',
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = 1\\}': 'zero'
		};
		for (const seed of SEEDS) {
			const q = await generateQuestion(modulePath, seed);
			expect(q.prompt.length).toBeGreaterThan(0);
			const texts = q.options!.map((o) => o.text);
			expect(new Set(texts).size).toBe(4);
			for (const t of texts) expect(Object.values(AXIOMS)).toContain(t);

			const data = JSON.parse(q.seed) as McData;
			// Independent catalog re-check: the seed's failingAxiom must match the
			// expected classification for the rendered set, and the correct option
			// must be that axiom's label.
			expect(expectedAxiom[data.desc as string]).toBe(data.failingAxiom);
			expect(texts[data.correctIndex]).toBe(AXIOMS[data.failingAxiom as string]);

			await expectOnlyCorrectIndexMarks(modulePath, q, data);
		}
	}, 60_000);

	it('is deterministic for a repeated seed', async () => {
		const modulePath = QT('axiom-fail');
		const a = await generateQuestion(modulePath, 13);
		const b = await generateQuestion(modulePath, 13);
		expect(b.prompt).toBe(a.prompt);
		expect(b.seed).toBe(a.seed);
	});
});

describe('QT zero-vector (multiple-choice)', () => {
	it('renders the catalog zero vector and three distinct distractors', async () => {
		const modulePath = QT('zero-vector');
		for (const seed of SEEDS) {
			const q = await generateQuestion(modulePath, seed);
			expect(q.prompt.length).toBeGreaterThan(0);
			const texts = q.options!.map((o) => o.text);
			expect(texts).toHaveLength(4);
			expect(new Set(texts).size).toBe(4);
			for (const t of texts) expect(t.length).toBeGreaterThan(0);

			const data = JSON.parse(q.seed) as McData;
			const params = data.params as { kind: string; n?: number; m?: number };
			// Independent re-derivation of the expected zero vector.
			let expected: string;
			if (params.kind === 'Pn') {
				expected = '$0$';
			} else if (params.kind === 'Mmn') {
				const zeros = Array.from({ length: params.m! }, () =>
					Array.from({ length: params.n! }, () => '0').join(' & ')
				).join(' \\\\ ');
				expected = `$\\begin{pmatrix} ${zeros} \\end{pmatrix}$`;
			} else {
				const zeros = Array.from({ length: params.n! }, () => '0').join(',\\ ');
				expected = `$\\left(${zeros}\\right)$`;
			}
			expect(texts[data.correctIndex]).toBe(expected);

			await expectOnlyCorrectIndexMarks(modulePath, q, data);
		}
	}, 60_000);

	it('is deterministic for a repeated seed', async () => {
		const modulePath = QT('zero-vector');
		const a = await generateQuestion(modulePath, 17);
		const b = await generateQuestion(modulePath, 17);
		expect(b.prompt).toBe(a.prompt);
		expect(b.seed).toBe(a.seed);
	});
});

describe('QT dimension-count (numeric)', () => {
	it('recomputes the dimension from the seed and marks only the exact integer', async () => {
		const modulePath = QT('dimension-count');
		for (const seed of SEEDS) {
			const q = await generateQuestion(modulePath, seed);
			expect(q.prompt.length).toBeGreaterThan(0);
			expect(q.options).toBeUndefined();
			expect(q.prompt).toContain('\\mathbb{R}');

			const data = JSON.parse(q.seed) as {
				kind: string;
				params: Record<string, number>;
				expected: number;
			};
			const expected = expectedDimension(data.kind, data.params);
			expect(Number.isInteger(expected)).toBe(true);
			expect(data.expected).toBe(expected);

			const right = await markAnswer(modulePath, q.seed, expected);
			expect(right.correct).toBe(true);
			expect(right.marks).toBe(1);
			expect(right.solution).toContain(`= ${expected}`);

			expect((await markAnswer(modulePath, q.seed, expected + 1)).correct).toBe(false);
			expect((await markAnswer(modulePath, q.seed, null)).correct).toBe(false);
			expect((await markAnswer(modulePath, q.seed, 'not a number')).correct).toBe(false);
		}
	}, 60_000);

	it('is deterministic for a repeated seed', async () => {
		const modulePath = QT('dimension-count');
		const a = await generateQuestion(modulePath, 19);
		const b = await generateQuestion(modulePath, 19);
		expect(b.prompt).toBe(a.prompt);
		expect(b.seed).toBe(a.seed);
	});
});

describe('QT subspace-decision (multiple-choice)', () => {
	it('derives the correct option from the catalog classification', async () => {
		const modulePath = QT('subspace-decision');
		const YES = 'Yes, it is a subspace';
		const ZERO = 'No — it does not contain the zero vector';
		const ADD = 'No — it is not closed under addition';
		const SCALAR = 'No — it is not closed under scalar multiplication';

		// Independent classification map keyed by the set description.
		const catalog: Record<string, string> = {
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid y = 2x\\}': YES,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y = 0\\}': YES,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x = 0\\}': YES,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid 2x - y = 0\\}': YES,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y = 1\\}': ZERO,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x = 1\\}': ZERO,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid y = x^2\\}': ADD,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x = y^2\\}': ADD,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\ge 0\\}': SCALAR,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\ge 0,\\ y \\ge 0\\}': SCALAR,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid xy = 0\\}': ADD,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 + y^2 = 1\\}': ZERO,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 + y^2 \\le 1\\}': SCALAR,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y \\ge 0\\}': SCALAR,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid xy \\ge 0\\}': ADD,
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x + y + z = 0\\}': YES,
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = x + y\\}': YES,
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = 2x\\}': YES,
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x = y = z\\}': YES,
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x^2 + y^2 + z^2 = 0\\}': YES,
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x + y + z = 1\\}': ZERO,
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = x^2 + y^2\\}': ADD,
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x \\ge 0\\}': SCALAR,
			'\\{p \\in P_2(\\mathbb{R}) \\mid p(7) = 0\\}': YES,
			'\\{p \\in P_2(\\mathbb{R}) \\mid p(0) = 0\\}': YES,
			'\\{p \\in P_2(\\mathbb{R}) \\mid p(0) = p(1)\\}': YES,
			"\\{p \\in P_2(\\mathbb{R}) \\mid p'(0) = 0\\}": YES,
			'\\{p \\in P_2(\\mathbb{R}) \\mid p(0) = 7\\}': ZERO,
			'\\{p \\in P_2(\\mathbb{R}) \\mid p(1) = 1\\}': ZERO,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid y = 0\\}': YES,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x = 2y\\}': YES,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid 3x + y = 0\\}': YES,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid y = 1\\}': ZERO,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid y = x^3\\}': ADD,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid y \\ge 0\\}': SCALAR,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\le 0\\}': SCALAR,
			'\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 = y^2\\}': ADD,
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x = 2z\\}': YES,
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid y = 0\\}': YES,
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x + y + z = 2\\}': ZERO,
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = 1\\}': ZERO,
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid y \\ge 0\\}': SCALAR,
			'\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = x^3\\}': ADD,
			'\\{p \\in P_2(\\mathbb{R}) \\mid p(2) = 0\\}': YES,
			'\\{p \\in P_2(\\mathbb{R}) \\mid p(1) = p(2)\\}': YES,
			'\\{p \\in P_2(\\mathbb{R}) \\mid p(0) = 0 \\text{ and } p(1) = 0\\}': YES,
			'\\{p \\in P_2(\\mathbb{R}) \\mid p(1) = 7\\}': ZERO,
			"\\{p \\in P_2(\\mathbb{R}) \\mid p'(1) = 1\\}": ZERO
		};

		for (const seed of SEEDS) {
			const q = await generateQuestion(modulePath, seed);
			expect(q.prompt.length).toBeGreaterThan(0);
			const texts = q.options!.map((o) => o.text);
			expect(texts).toHaveLength(4);
			expect(new Set(texts).size).toBe(4);
			expect(new Set(texts)).toEqual(new Set([YES, ZERO, ADD, SCALAR]));

			const data = JSON.parse(q.seed) as McData;
			const expected = catalog[data.desc as string];
			expect(expected, `unknown subset: ${data.desc}`).toBeDefined();
			expect(texts[data.correctIndex]).toBe(expected);

			await expectOnlyCorrectIndexMarks(modulePath, q, data);
		}
	}, 60_000);

	it('is deterministic for a repeated seed', async () => {
		const modulePath = QT('subspace-decision');
		const a = await generateQuestion(modulePath, 23);
		const b = await generateQuestion(modulePath, 23);
		expect(b.prompt).toBe(a.prompt);
		expect(b.seed).toBe(a.seed);
	});
});

// Run-level dedup: the server threads the returned `state` into the next draw
// of the same type. These tests simulate a run by doing exactly that, then
// assert that the chosen question identities do not repeat within the run and
// that different run seeds diverge.
describe('run-level dedup (state)', () => {
	const DRAWS = 8;
	const RUN_A = 12345;
	const RUN_B = 67890;

	// Simulate a run: thread each returned state into the next generate call.
	async function runSeeds(modulePath: string, runSeed: number, draws: number): Promise<string[]> {
		let state: Record<string, unknown> = {};
		const seeds: string[] = [];
		for (let i = 0; i < draws; i++) {
			const q = await generateQuestion(modulePath, mixSeed(runSeed, i), { state });
			state = (q.state ?? {}) as Record<string, unknown>;
			seeds.push(q.seed);
		}
		return seeds;
	}

	function catalogDesc(seed: string): string {
		return (JSON.parse(seed) as { desc: string }).desc;
	}

	function correctOptionText(seed: string): string {
		const data = JSON.parse(seed) as McData;
		return data.options[data.correctIndex].text;
	}

	function paramIdentity(seed: string): string {
		const data = JSON.parse(seed) as { params: unknown };
		return JSON.stringify(data.params);
	}

	function kindParamIdentity(seed: string): string {
		const data = JSON.parse(seed) as { kind: string; params: unknown };
		return `${data.kind}|${JSON.stringify(data.params)}`;
	}

	async function expectNoRepeats(
		modulePath: string,
		identityOf: (seed: string) => string
	): Promise<string[]> {
		const seeds = await runSeeds(modulePath, RUN_A, DRAWS);
		const identities = seeds.map(identityOf);
		expect(new Set(identities).size).toBe(DRAWS);
		return identities;
	}

	async function expectRunVariety(
		modulePath: string,
		identityOf: (seed: string) => string
	): Promise<void> {
		const a = (await runSeeds(modulePath, RUN_A, DRAWS)).map(identityOf);
		const b = (await runSeeds(modulePath, RUN_B, DRAWS)).map(identityOf);
		expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
	}

	it('does not repeat questions within a run (all six types)', async () => {
		await expectNoRepeats(QT('set-membership'), catalogDesc);
		await expectNoRepeats(QT('axiom-fail'), catalogDesc);
		await expectNoRepeats(QT('subspace-decision'), catalogDesc);
		await expectNoRepeats(QT('closure-property'), correctOptionText);
		await expectNoRepeats(QT('zero-vector'), paramIdentity);
		await expectNoRepeats(QT('dimension-count'), kindParamIdentity);
	}, 60_000);

	it('produces different identity sequences for different run seeds', async () => {
		await expectRunVariety(QT('set-membership'), catalogDesc);
		await expectRunVariety(QT('axiom-fail'), catalogDesc);
		await expectRunVariety(QT('subspace-decision'), catalogDesc);
		await expectRunVariety(QT('closure-property'), correctOptionText);
		await expectRunVariety(QT('zero-vector'), paramIdentity);
		await expectRunVariety(QT('dimension-count'), kindParamIdentity);
	}, 60_000);

	it('remains valid and deterministic with no state (backward compatible)', async () => {
		for (const id of [
			'set-membership',
			'closure-property',
			'axiom-fail',
			'zero-vector',
			'dimension-count',
			'subspace-decision'
		]) {
			const modulePath = QT(id);
			const a = await generateQuestion(modulePath, 7);
			const b = await generateQuestion(modulePath, 7);
			expect(a.prompt.length).toBeGreaterThan(0);
			expect(b.prompt).toBe(a.prompt);
			expect(b.seed).toBe(a.seed);
		}
	}, 60_000);

	// closure-property additionally tracks every option shown so far in
	// state.options; a run should show mostly-fresh options across questions.
	it('closure-property avoids repeating option texts across a run', async () => {
		let state: Record<string, unknown> = {};
		const shown: string[] = [];
		for (let i = 0; i < 4; i++) {
			const q = await generateQuestion(QT('closure-property'), mixSeed(RUN_A, i), { state });
			for (const o of q.options!) shown.push(o.text);
			state = (q.state ?? {}) as Record<string, unknown>;
		}
		const unique = new Set(shown).size;
		// 16 option slots; the pool is large enough that overlap is bounded.
		expect(unique).toBeGreaterThanOrEqual(12);
	}, 60_000);
});
