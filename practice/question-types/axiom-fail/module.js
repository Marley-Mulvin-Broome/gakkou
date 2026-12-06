// axiom-fail question type (multiple choice).
//
// Presents a candidate subset that is NOT a vector space and asks which
// vector-space axiom it fails. The four fixed answer choices are the axiom
// names; each catalog entry names the specific axiom that (most cleanly) fails,
// with an explicit counterexample recorded alongside it. The generator derives
// the correct option from the catalog and shuffles deterministically; the
// correct index is packed into the seed so `mark` is pure.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

const AXIOMS = {
	addition: 'Closure under addition',
	scalar: 'Closure under scalar multiplication',
	zero: 'Existence of a zero vector',
	negatives: 'Existence of negatives (additive inverses)'
};

// Each catalog entry records the failing axiom (`failingAxiom`) plus a concrete
// counterexample (`witness`) for documentation and cross-checking. All sets are
// genuinely not vector spaces.
const CATALOG = [
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x > 0\\}',
		failingAxiom: 'scalar',
		witness: '$(-1)(1,0) = (-1,0) \\notin S$'
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 + y^2 = 1\\}',
		failingAxiom: 'addition',
		witness: '$(1,0) + (0,1) = (1,1) \\notin S$'
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y = 1\\}',
		failingAxiom: 'zero',
		witness: '$(0,0) \\notin S$ since $0 + 0 \\ne 1$'
	},
	{
		desc: '\\{ax^2 + bx + c \\in P_2(\\mathbb{R}) \\mid a \\neq 0\\}',
		failingAxiom: 'zero',
		witness: 'the zero polynomial has $a = 0$, so it is not in $S$'
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\ge 0\\}',
		failingAxiom: 'scalar',
		witness: '$(-1)(1,0) = (-1,0) \\notin S$'
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x = 1\\}',
		failingAxiom: 'zero',
		witness: '$(0,0) \\notin S$ since $0 \\ne 1$'
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = x^2\\}',
		failingAxiom: 'addition',
		witness: '$(1,1) + (1,1) = (2,4) \\notin S$'
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid xy \\ge 0\\}',
		failingAxiom: 'addition',
		witness: '$(1,1) + (-2,1) = (-1,2)$, but $(-1)(2) = -2 < 0$ so the sum is not in $S$'
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid xy = 0\\}',
		failingAxiom: 'addition',
		witness: '$(1,0) + (0,1) = (1,1) \\notin S$'
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y = 2\\}',
		failingAxiom: 'zero',
		witness: '$(0,0) \\notin S$ since $0 + 0 \\ne 2$'
	},
	{
		desc: '\\{p \\in P_2(\\mathbb{R}) \\mid p(0) = 1\\}',
		failingAxiom: 'zero',
		witness: 'the zero polynomial has $p(0) = 0 \\ne 1$'
	},
	{
		desc: '\\{ax^2 \\in P_2(\\mathbb{R}) \\mid a \\ge 0\\}',
		failingAxiom: 'scalar',
		witness: '$(-1)(x^2) = -x^2 \\notin S$'
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\le 0\\}',
		failingAxiom: 'scalar',
		witness: '$(-1)(-1,0) = (1,0) \\notin S$'
	},
	{
		desc: '\\{ax^2 + bx + c \\in P_2(\\mathbb{R}) \\mid a = 1\\}',
		failingAxiom: 'zero',
		witness: 'the zero polynomial has $a = 0 \\ne 1$'
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x = 2\\}',
		failingAxiom: 'zero',
		witness: '$(0,0) \\notin S$ since $0 \\ne 2$'
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 + y^2 \\le 1\\}',
		failingAxiom: 'scalar',
		witness: '$3(1,0) = (3,0) \\notin S$ since $9 > 1$'
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = x^3\\}',
		failingAxiom: 'addition',
		witness: '$(1,1) + (2,8) = (3,9)$, but $3^3 = 27 \\ne 9$ so the sum is not in $S$'
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 + y^2 = 4\\}',
		failingAxiom: 'addition',
		witness: '$(2,0) + (0,2) = (2,2)$, but $2^2 + 2^2 = 8 \\ne 4$ so the sum is not in $S$'
	},
	{
		desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = 1\\}',
		failingAxiom: 'zero',
		witness: '$(0,0,0) \\notin S$ since $0 \\ne 1$'
	}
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

	// Four fixed axiom labels, shuffled; correctIndex points at the failing one.
	const labels = [AXIOMS.addition, AXIOMS.scalar, AXIOMS.zero, AXIOMS.negatives];
	shuffle(rng, labels);

	const correctText = AXIOMS[entry.failingAxiom];
	const options = labels.map((text) => ({ text }));
	const correctIndex = labels.indexOf(correctText);
	const seed = JSON.stringify({
		options,
		correctIndex,
		desc: entry.desc,
		failingAxiom: entry.failingAxiom
	});

	const prompt = `Which vector-space axiom does $S = ${entry.desc}$ fail (so that it is not a vector space)?`;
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
