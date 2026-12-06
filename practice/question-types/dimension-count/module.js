// dimension-count question type (numeric).
//
// Picks a standard real vector space — R^n (n = 1..6), P_n(R) (n = 0..5) or
// M_mn(R) (m,n = 1..4) — and asks for its dimension over R. The expected value
// is stored in the seed (kind + params) and `mark` recomputes it, so the answer
// is never trusted from the prompt. C^n is deliberately excluded (its dimension
// depends on whether it is viewed over R or C).
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

function dimensionOf(kind, params) {
	if (kind === 'Rn') return params.n;
	if (kind === 'Pn') return params.n + 1;
	if (kind === 'Mmn') return params.m * params.n;
	return NaN;
}

function labelOf(kind, params) {
	if (kind === 'Rn') return `\\mathbb{R}^{${params.n}}`;
	if (kind === 'Pn') return `P_{${params.n}}(\\mathbb{R})`;
	if (kind === 'Mmn') return `M_{${params.m}${params.n}}(\\mathbb{R})`;
	return '';
}

// Enumerate every concrete (kind, params) this type can pose, so the dedup key
// is a stable identity independent of any later rng draws.
function allParams() {
	const out = [];
	for (let n = 1; n <= 6; n++) out.push({ kind: 'Rn', params: { n } });
	for (let n = 0; n <= 5; n++) out.push({ kind: 'Pn', params: { n } });
	for (let m = 1; m <= 4; m++) for (let n = 1; n <= 4; n++) out.push({ kind: 'Mmn', params: { m, n } });
	return out;
}

function pickUnseen(rng, pool, state, keyOf) {
	const used = Array.isArray(state.used) ? state.used : [];
	const usedSet = {};
	for (const k of used) usedSet[k] = true;
	const fresh = pool.filter((e) => !usedSet[keyOf(e)]);
	const from = fresh.length > 0 ? fresh : pool;
	const entry = from[rng.int(0, from.length - 1)];
	used.push(keyOf(entry));
	state.used = used;
	return entry;
}

export function generate(rng, state) {
	state = state || {};
	const chosen = pickUnseen(rng, allParams(), state, (e) => e.kind + '|' + JSON.stringify(e.params));
	const kind = chosen.kind;
	const params = chosen.params;

	const expected = dimensionOf(kind, params);
	const seed = JSON.stringify({ kind, params, expected });
	const prompt = `What is the dimension of $${labelOf(kind, params)}$, as a vector space over $\\mathbb{R}$?`;
	return { prompt, seed };
}

export function mark(seed, answer) {
	const data = JSON.parse(seed);
	const expected = data.expected;
	const got = typeof answer === 'number' ? answer : Number(answer);
	const correct =
		answer !== null &&
		answer !== undefined &&
		Number.isFinite(got) &&
		got === expected;

	const label = labelOf(data.kind, data.params);
	return {
		correct,
		marks: correct ? 1 : 0,
		maxMarks: 1,
		solution: `$\\dim ${label} = ${expected}$`
	};
}
