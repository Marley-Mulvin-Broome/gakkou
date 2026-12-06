// subspace-monotonic question type (multiple choice).
//
// Presents a subset C ⊂ P_3(ℝ) defined by a condition and asks whether it is a
// subspace of P_3. A small catalog of cases carries a known classification and
// the reason. The four options are "Yes/No" paired with a reason, and the
// correct option is derived from the catalog's classification. Options are
// shuffled deterministically; the correct index is packed into the seed so
// `mark` is pure.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

const CATALOG = [
	{
		desc: '\\{p(x) = x^3 + a x^2 + b x + c\\}',
		isSubspace: false,
		reason: 'zero'
	},
	{
		desc: '\\{p(x) = a x^3 + b x + c\\}',
		isSubspace: true,
		reason: null
	},
	{
		desc: '\\{p \\mid p(0) = p(5) = 1\\}',
		isSubspace: false,
		reason: 'zero'
	},
	{
		desc: '\\{p \\mid p(-4) = p(3) = 0\\}',
		isSubspace: true,
		reason: null
	}
];

const OPTIONS = [
	{ key: 'yes', text: 'Yes — closed under addition and scalar multiplication' },
	{ key: 'zero', text: 'No — the zero polynomial is not in $C$' },
	{ key: 'addition', text: 'No — not closed under addition' },
	{ key: 'scalar', text: 'No — not closed under scalar multiplication' }
];

function pickUnseen(rng, state, choose, maxTries) {
	if (!state) state = {};
	const used = Array.isArray(state.used) ? state.used : [];
	const usedSet = {};
	for (const k of used) usedSet[k] = true;
	const tries = maxTries || 100;
	for (let i = 0; i < tries; i++) {
		const cand = choose(rng);
		if (!usedSet[cand.key]) {
			used.push(cand.key);
			state.used = used;
			return cand;
		}
	}
	const cand = choose(rng);
	used.push(cand.key);
	state.used = used;
	return cand;
}

function chooseEntry(rng) {
	const idx = rng.int(0, CATALOG.length - 1);
	return { key: CATALOG[idx].desc, idx };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, chooseEntry, 100);
	const entry = CATALOG[cand.idx];
	const correctKey = entry.isSubspace ? 'yes' : entry.reason;

	const order = OPTIONS.slice();
	for (let i = order.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = order[i];
		order[i] = order[j];
		order[j] = tmp;
	}

	const options = order.map((o) => ({ text: o.text }));
	const correctIndex = order.findIndex((o) => o.key === correctKey);
	const seed = JSON.stringify({ options, correctIndex, desc: entry.desc });
	const rendered = options;

	const prompt = `Is $C = ${entry.desc} \\subset P_3(\\mathbb{R})$ a subspace of $P_3(\\mathbb{R})$?`;

	return { prompt, seed, options };
}

export function mark(seed, answer) {
	const data = JSON.parse(seed);
	const correctIndex = data.correctIndex;
	const options = data.options;
	const correct =
		answer !== null &&
		answer !== undefined &&
		Number.isFinite(Number(answer)) &&
		Number(answer) === correctIndex;
	const solution = options[correctIndex] ? options[correctIndex].text : '';
	return { correct, marks: correct ? 1 : 0, maxMarks: 1, solution };
}
