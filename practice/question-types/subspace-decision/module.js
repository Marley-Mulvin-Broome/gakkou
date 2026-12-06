// subspace-decision question type (multiple choice).
//
// Presents a subset S (of R², R³ or P₂(R)) and asks whether it is a subspace.
// The four answer choices are always the same — "Yes", or "No" identifying
// exactly one failing Subspace-Theorem condition — and the correct one is
// derived from the catalog's `isSubspace` / `failingCondition` fields. Every
// catalog classification is mathematically verified (see the unit test). The
// options are shuffled deterministically and the correct index is packed into
// the seed, so `mark` is pure.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

const OPTIONS = [
	{ key: 'yes', text: 'Yes, it is a subspace' },
	{ key: 'zero', text: 'No — it does not contain the zero vector' },
	{ key: 'addition', text: 'No — it is not closed under addition' },
	{ key: 'scalar', text: 'No — it is not closed under scalar multiplication' }
];

// ambient: LaTeX ambient space; isSubspace: boolean; failingCondition: one of
// 'zero' | 'addition' | 'scalar' when not a subspace.
const CATALOG = [
	// ---- Subspaces of R² ----
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = 2x\\}', ambient: '\\mathbb{R}^2', isSubspace: true, failingCondition: null },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y = 0\\}', ambient: '\\mathbb{R}^2', isSubspace: true, failingCondition: null },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x = 0\\}', ambient: '\\mathbb{R}^2', isSubspace: true, failingCondition: null },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid 2x - y = 0\\}', ambient: '\\mathbb{R}^2', isSubspace: true, failingCondition: null },
	// ---- Not subspaces of R² ----
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y = 1\\}', ambient: '\\mathbb{R}^2', isSubspace: false, failingCondition: 'zero' },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x = 1\\}', ambient: '\\mathbb{R}^2', isSubspace: false, failingCondition: 'zero' },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = x^2\\}', ambient: '\\mathbb{R}^2', isSubspace: false, failingCondition: 'addition' },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x = y^2\\}', ambient: '\\mathbb{R}^2', isSubspace: false, failingCondition: 'addition' },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\ge 0\\}', ambient: '\\mathbb{R}^2', isSubspace: false, failingCondition: 'scalar' },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\ge 0,\\ y \\ge 0\\}', ambient: '\\mathbb{R}^2', isSubspace: false, failingCondition: 'scalar' },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid xy = 0\\}', ambient: '\\mathbb{R}^2', isSubspace: false, failingCondition: 'addition' },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 + y^2 = 1\\}', ambient: '\\mathbb{R}^2', isSubspace: false, failingCondition: 'zero' },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 + y^2 \\le 1\\}', ambient: '\\mathbb{R}^2', isSubspace: false, failingCondition: 'scalar' },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y \\ge 0\\}', ambient: '\\mathbb{R}^2', isSubspace: false, failingCondition: 'scalar' },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid xy \\ge 0\\}', ambient: '\\mathbb{R}^2', isSubspace: false, failingCondition: 'addition' },
	// ---- R³ ----
	{ desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x + y + z = 0\\}', ambient: '\\mathbb{R}^3', isSubspace: true, failingCondition: null },
	{ desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = x + y\\}', ambient: '\\mathbb{R}^3', isSubspace: true, failingCondition: null },
	{ desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = 2x\\}', ambient: '\\mathbb{R}^3', isSubspace: true, failingCondition: null },
	{ desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x = y = z\\}', ambient: '\\mathbb{R}^3', isSubspace: true, failingCondition: null },
	{ desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x^2 + y^2 + z^2 = 0\\}', ambient: '\\mathbb{R}^3', isSubspace: true, failingCondition: null },
	{ desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x + y + z = 1\\}', ambient: '\\mathbb{R}^3', isSubspace: false, failingCondition: 'zero' },
	{ desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = x^2 + y^2\\}', ambient: '\\mathbb{R}^3', isSubspace: false, failingCondition: 'addition' },
	{ desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x \\ge 0\\}', ambient: '\\mathbb{R}^3', isSubspace: false, failingCondition: 'scalar' },
	// ---- P₂(R) ----
	{ desc: '\\{p \\in P_2(\\mathbb{R}) \\mid p(7) = 0\\}', ambient: 'P_2(\\mathbb{R})', isSubspace: true, failingCondition: null },
	{ desc: '\\{p \\in P_2(\\mathbb{R}) \\mid p(0) = 0\\}', ambient: 'P_2(\\mathbb{R})', isSubspace: true, failingCondition: null },
	{ desc: '\\{p \\in P_2(\\mathbb{R}) \\mid p(0) = p(1)\\}', ambient: 'P_2(\\mathbb{R})', isSubspace: true, failingCondition: null },
	{ desc: "\\{p \\in P_2(\\mathbb{R}) \\mid p'(0) = 0\\}", ambient: 'P_2(\\mathbb{R})', isSubspace: true, failingCondition: null },
	{ desc: '\\{p \\in P_2(\\mathbb{R}) \\mid p(0) = 7\\}', ambient: 'P_2(\\mathbb{R})', isSubspace: false, failingCondition: 'zero' },
	{ desc: '\\{p \\in P_2(\\mathbb{R}) \\mid p(1) = 1\\}', ambient: 'P_2(\\mathbb{R})', isSubspace: false, failingCondition: 'zero' },
	// ---- Additional subspaces of R² ----
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = 0\\}', ambient: '\\mathbb{R}^2', isSubspace: true, failingCondition: null },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x = 2y\\}', ambient: '\\mathbb{R}^2', isSubspace: true, failingCondition: null },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid 3x + y = 0\\}', ambient: '\\mathbb{R}^2', isSubspace: true, failingCondition: null },
	// ---- Additional non-subspaces of R² ----
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = 1\\}', ambient: '\\mathbb{R}^2', isSubspace: false, failingCondition: 'zero' },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = x^3\\}', ambient: '\\mathbb{R}^2', isSubspace: false, failingCondition: 'addition' },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y \\ge 0\\}', ambient: '\\mathbb{R}^2', isSubspace: false, failingCondition: 'scalar' },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\le 0\\}', ambient: '\\mathbb{R}^2', isSubspace: false, failingCondition: 'scalar' },
	{ desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 = y^2\\}', ambient: '\\mathbb{R}^2', isSubspace: false, failingCondition: 'addition' },
	// ---- Additional R³ ----
	{ desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x = 2z\\}', ambient: '\\mathbb{R}^3', isSubspace: true, failingCondition: null },
	{ desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid y = 0\\}', ambient: '\\mathbb{R}^3', isSubspace: true, failingCondition: null },
	{ desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x + y + z = 2\\}', ambient: '\\mathbb{R}^3', isSubspace: false, failingCondition: 'zero' },
	{ desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = 1\\}', ambient: '\\mathbb{R}^3', isSubspace: false, failingCondition: 'zero' },
	{ desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid y \\ge 0\\}', ambient: '\\mathbb{R}^3', isSubspace: false, failingCondition: 'scalar' },
	{ desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = x^3\\}', ambient: '\\mathbb{R}^3', isSubspace: false, failingCondition: 'addition' },
	// ---- Additional P₂(R) ----
	{ desc: '\\{p \\in P_2(\\mathbb{R}) \\mid p(2) = 0\\}', ambient: 'P_2(\\mathbb{R})', isSubspace: true, failingCondition: null },
	{ desc: '\\{p \\in P_2(\\mathbb{R}) \\mid p(1) = p(2)\\}', ambient: 'P_2(\\mathbb{R})', isSubspace: true, failingCondition: null },
	{ desc: '\\{p \\in P_2(\\mathbb{R}) \\mid p(0) = 0 \\text{ and } p(1) = 0\\}', ambient: 'P_2(\\mathbb{R})', isSubspace: true, failingCondition: null },
	{ desc: '\\{p \\in P_2(\\mathbb{R}) \\mid p(1) = 7\\}', ambient: 'P_2(\\mathbb{R})', isSubspace: false, failingCondition: 'zero' },
	{ desc: "\\{p \\in P_2(\\mathbb{R}) \\mid p'(1) = 1\\}", ambient: 'P_2(\\mathbb{R})', isSubspace: false, failingCondition: 'zero' }
];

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

function shuffle(rng, arr) {
	for (let i = arr.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = arr[i];
		arr[i] = arr[j];
		arr[j] = tmp;
	}
}

export function generate(rng, state) {
	state = state || {};
	const entry = pickUnseen(rng, CATALOG, state, (e) => e.desc);
	const correctKey = entry.isSubspace ? 'yes' : entry.failingCondition;

	const order = OPTIONS.slice();
	shuffle(rng, order);

	const options = order.map((o) => ({ text: o.text }));
	const correctIndex = order.findIndex((o) => o.key === correctKey);
	const seed = JSON.stringify({ options, correctIndex, ambient: entry.ambient, desc: entry.desc });

	const prompt = `Is $S = ${entry.desc}$ a subspace of $${entry.ambient}$?`;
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
