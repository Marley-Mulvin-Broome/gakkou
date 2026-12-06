import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { normalizeLatex } from './latex';

// mathjs is CJS-only here; load it via createRequire exactly as the sandbox
// tests do, so we can assert the normalized output actually parses/evaluates.
const require = createRequire(import.meta.url);
const math = require('mathjs') as {
	parse: (s: string) => unknown;
	simplify: (s: string) => { toString: () => string };
	evaluate: (s: string) => unknown;
};

describe('normalizeLatex — passthrough of plain mathjs forms', () => {
	for (const plain of ['24x^3', 'x/2', 'sqrt(x)', '2*x', 'pi']) {
		it(`leaves '${plain}' unchanged`, () => {
			expect(normalizeLatex(plain)).toBe(plain);
		});
	}

	it('is idempotent-ish on plain mathjs', () => {
		expect(normalizeLatex(normalizeLatex('24x^3'))).toBe('24x^3');
	});
});

describe('normalizeLatex — frac / sqrt / braces', () => {
	it('converts \\frac to a division and parses equal to the intended value', () => {
		expect(normalizeLatex('\\frac{x^3}{2}')).toBe('((x^3)/(2))');
		expect(math.simplify(`(${normalizeLatex('\\frac{x^3}{2}')}) - (x^3/2)`).toString()).toBe('0');
	});

	it('converts \\frac{24x^3}{1} to 24x^3', () => {
		const norm = normalizeLatex('\\frac{24x^3}{1}');
		expect(math.simplify(`(${norm}) - (24x^3)`).toString()).toBe('0');
	});

	it('handles nested \\frac{\\frac{a}{b}}{c}', () => {
		const norm = normalizeLatex('\\frac{\\frac{a}{b}}{c}');
		expect(math.simplify(`(${norm}) - (a/(b*c))`).toString()).toBe('0');
	});

	it('handles the \\dfrac and \\tfrac aliases', () => {
		expect(normalizeLatex('\\dfrac{a}{b}')).toBe('((a)/(b))');
		expect(normalizeLatex('\\tfrac{a}{b}')).toBe('((a)/(b))');
	});

	it('converts \\sqrt{x} and \\sqrt[3]{x}', () => {
		expect(normalizeLatex('\\sqrt{x}')).toBe('sqrt(x)');
		const cube = normalizeLatex('\\sqrt[3]{x}');
		expect(math.simplify(`(${cube}) - (x^(1/3))`).toString()).toBe('0');
	});
});

describe('normalizeLatex — grouping and common macros', () => {
	it('converts exponent braces to parenthesised groups', () => {
		expect(normalizeLatex('x^{3}')).toBe('x^(3)');
		expect(normalizeLatex('x^{-2}')).toBe('x^(-2)');
	});

	it('converts plain {...} groups', () => {
		expect(normalizeLatex('{a+b}')).toBe('(a+b)');
	});

	it('handles greek letters', () => {
		expect(normalizeLatex('\\pi')).toBe('pi');
		expect(normalizeLatex('2\\pi')).toBe('2pi');
		expect(normalizeLatex('\\theta')).toBe('theta');
	});

	it('strips the backslash from named functions', () => {
		expect(normalizeLatex('\\sin(x)')).toBe('sin(x)');
		expect(normalizeLatex('\\ln(x)')).toBe('ln(x)');
		expect(normalizeLatex('\\arctan(x)')).toBe('arctan(x)');
	});

	it('converts operators and infinity', () => {
		expect(normalizeLatex('a \\cdot b')).toBe('a * b');
		expect(normalizeLatex('a \\times b')).toBe('a * b');
		expect(normalizeLatex('a \\div b')).toBe('a / b');
		expect(normalizeLatex('\\infty')).toBe('Infinity');
	});

	it('strips \\left and \\right but keeps the delimiter', () => {
		expect(normalizeLatex('\\left(x\\right)')).toBe('(x)');
		expect(normalizeLatex('\\left(\\frac{a}{b}\\right)')).toBe('(((a)/(b)))');
	});

	it('strips math delimiters and spacing macros', () => {
		expect(normalizeLatex('$x+1$')).toBe('x+1');
		expect(normalizeLatex('$$x+1$$')).toBe('x+1');
		expect(normalizeLatex('\\(x+1\\)')).toBe('x+1');
		expect(normalizeLatex('\\[x+1\\]')).toBe('x+1');
		expect(normalizeLatex('a\\,b\\;c\\quad d')).toBe('abc  d');
	});
});

describe('normalizeLatex — parseability of representative answers', () => {
	const cases: Array<[string, string]> = [
		['\\frac{24x^3}{1}', '24x^3'],
		['\\frac{x^3}{2}', 'x^3/2'],
		['x^{3}', 'x^3'],
		['x^{-2}', 'x^(-2)'],
		['\\sqrt{x}', 'sqrt(x)'],
		['\\left(24x^{3}\\right)', '24x^3'],
		['\\pi', 'pi']
	];

	for (const [tex, intended] of cases) {
		it(`'${tex}' normalizes to something equal to ${intended}`, () => {
			const norm = normalizeLatex(tex);
			expect(() => math.parse(norm)).not.toThrow();
			expect(math.simplify(`(${norm}) - (${intended})`).toString()).toBe('0');
		});
	}
});

describe('normalizeLatex — robustness (never throws)', () => {
	for (const weird of ['', '\\', '$', '\\frac{', '{{{', '}']) {
		it(`does not throw on ${JSON.stringify(weird)}`, () => {
			expect(() => normalizeLatex(weird)).not.toThrow();
			expect(typeof normalizeLatex(weird)).toBe('string');
		});
	}

	it('returns the best-effort remainder for an incomplete frac', () => {
		expect(typeof normalizeLatex('\\frac{x}')).toBe('string');
	});
});
