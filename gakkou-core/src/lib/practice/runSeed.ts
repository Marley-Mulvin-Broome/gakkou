// Deterministic per-run seeding for practice sessions.
export function parseRunSeed(raw: string | null): number | null {
	if (raw === null) return null;
	const trimmed = raw.trim();
	if (!/^\d+$/.test(trimmed)) return null;
	const n = Number(trimmed);
	if (!Number.isFinite(n) || n < 0) return null;
	return n >>> 0;
}

export function randomRunSeed(): number {
	return Math.floor(Math.random() * 0x1_0000_0000) >>> 0;
}

// Mix a run seed with a question index into an independent 32-bit seed
// (splitmix32-style finalizer) so each question gets its own rng stream and
// different runs diverge.
export function mixSeed(runSeed: number, index: number): number {
	let h = (runSeed ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0;
	h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
	h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
	return (h ^ (h >>> 15)) >>> 0;
}
