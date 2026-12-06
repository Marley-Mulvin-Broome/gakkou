import { describe, it, expect } from 'vitest';
import { parseRunSeed, randomRunSeed, mixSeed } from './runSeed';

const MAX_UINT32 = 0xffff_ffff;

describe('parseRunSeed', () => {
	it('accepts non-negative integer strings', () => {
		expect(parseRunSeed('0')).toBe(0);
		expect(parseRunSeed('12345')).toBe(12345);
		expect(parseRunSeed(' 42 ')).toBe(42);
	});

	it('rejects null, empty, non-integer and negative input', () => {
		expect(parseRunSeed(null)).toBeNull();
		expect(parseRunSeed('')).toBeNull();
		expect(parseRunSeed('abc')).toBeNull();
		expect(parseRunSeed('-1')).toBeNull();
		expect(parseRunSeed('1.5')).toBeNull();
	});
});

describe('mixSeed', () => {
	it('is deterministic and returns an unsigned 32-bit int', () => {
		expect(mixSeed(12345, 0)).toBe(mixSeed(12345, 0));
		for (let i = 0; i < 10; i++) {
			const seed = mixSeed(12345, i);
			expect(Number.isInteger(seed)).toBe(true);
			expect(seed).toBeGreaterThanOrEqual(0);
			expect(seed).toBeLessThanOrEqual(MAX_UINT32);
		}
	});

	it('produces distinct values for i = 0..9 from one run seed', () => {
		const seeds = new Set(Array.from({ length: 10 }, (_, i) => mixSeed(12345, i)));
		expect(seeds.size).toBe(10);
	});

	it('gives different question streams for different run seeds', () => {
		const a = Array.from({ length: 10 }, (_, i) => mixSeed(1, i));
		const b = Array.from({ length: 10 }, (_, i) => mixSeed(2, i));
		expect(a).not.toEqual(b);
		expect(a[0]).not.toBe(b[0]);
	});
});

describe('randomRunSeed', () => {
	it('returns an unsigned 32-bit int', () => {
		for (let i = 0; i < 100; i++) {
			const seed = randomRunSeed();
			expect(Number.isInteger(seed)).toBe(true);
			expect(seed).toBeGreaterThanOrEqual(0);
			expect(seed).toBeLessThanOrEqual(MAX_UINT32);
		}
	});
});
