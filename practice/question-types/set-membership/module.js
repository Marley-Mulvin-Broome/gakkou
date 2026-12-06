// set-membership question type (multiple choice).
//
// Presents a curated set S ⊂ R² (or R³) defined by a simple condition and asks
// which of four small integer vectors is NOT in S. Exactly one option is an
// outsider; the other three are members. Membership is decided programmatically
// from the catalog's `inSet` predicate, so the generator never trusts a
// hard-coded label. Options are shuffled deterministically with the injected
// rng and the correct index is packed into the seed, making `mark` a pure
// function of (seed, answer).
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

// Each catalog entry: a LaTeX description, the ambient dim (2 or 3), a human
// label, and a membership predicate over an integer coordinate array.
const CATALOG = [
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = 2x\\}',
		dim: 2,
		inSet: (v) => v[1] === 2 * v[0]
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y = 0\\}',
		dim: 2,
		inSet: (v) => v[0] + v[1] === 0
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = x^2\\}',
		dim: 2,
		inSet: (v) => v[1] === v[0] * v[0]
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\ge 0,\\ y \\ge 0\\}',
		dim: 2,
		inSet: (v) => v[0] >= 0 && v[1] >= 0
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 + y^2 = 1\\}',
		dim: 2,
		inSet: (v) => v[0] * v[0] + v[1] * v[1] === 1
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid xy = 0\\}',
		dim: 2,
		inSet: (v) => v[0] * v[1] === 0
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y = 1\\}',
		dim: 2,
		inSet: (v) => v[0] + v[1] === 1
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = x\\}',
		dim: 2,
		inSet: (v) => v[1] === v[0]
	},
	{
		desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x + y + z = 0\\}',
		dim: 3,
		inSet: (v) => v[0] + v[1] + v[2] === 0
	},
	{
		desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = x + y\\}',
		dim: 3,
		inSet: (v) => v[2] === v[0] + v[1]
	},
	{
		desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = 2x\\}',
		dim: 3,
		inSet: (v) => v[2] === 2 * v[0]
	},
	{
		desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x = y = z\\}',
		dim: 3,
		inSet: (v) => v[0] === v[1] && v[1] === v[2]
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = -x\\}',
		dim: 2,
		inSet: (v) => v[1] === -v[0]
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 = y^2\\}',
		dim: 2,
		inSet: (v) => v[0] * v[0] === v[1] * v[1]
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\le 0\\}',
		dim: 2,
		inSet: (v) => v[0] <= 0
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = 0\\}',
		dim: 2,
		inSet: (v) => v[1] === 0
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = 2\\}',
		dim: 2,
		inSet: (v) => v[1] === 2
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 + y^2 \\le 1\\}',
		dim: 2,
		inSet: (v) => v[0] * v[0] + v[1] * v[1] <= 1
	},
	{
		desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x - z = 0\\}',
		dim: 3,
		inSet: (v) => v[0] - v[2] === 0
	},
	{
		desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid y = 0\\}',
		dim: 3,
		inSet: (v) => v[1] === 0
	},
	{
		desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x = 2y\\}',
		dim: 3,
		inSet: (v) => v[0] === 2 * v[1]
	},
	{
		desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x \\ge 0\\}',
		dim: 3,
		inSet: (v) => v[0] >= 0
	}
];

const RANGE = [-3, 3];

function key(v) {
	return v.join('|');
}

// Choose an entry from `pool` whose key has not been used yet this run.
// Keys already used are in state.used; exhausted pools fall back to the full
// pool so a draw never fails.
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

// Enumerate every integer vector in RANGE^dim, split into members / outsiders.
function poolFor(entry) {
	const members = [];
	const outsiders = [];
	const walk = (prefix) => {
		if (prefix.length === entry.dim) {
			if (entry.inSet(prefix)) members.push(prefix.slice());
			else outsiders.push(prefix.slice());
			return;
		}
		for (let c = RANGE[0]; c <= RANGE[1]; c++) {
			prefix.push(c);
			walk(prefix);
			prefix.pop();
		}
	};
	walk([]);
	return { members, outsiders };
}

function pickDistinct(rng, pool, exclude, count) {
	const chosen = [];
	const used = {};
	for (const v of exclude) used[key(v)] = true;
	// Deterministic rejection sampling: bounded by the pool size, and the pools
	// are large (>= 44 outsiders, >= 4 members) so it always terminates.
	let guard = 0;
	while (chosen.length < count && guard < 1000) {
		guard++;
		const v = pool[rng.int(0, pool.length - 1)];
		if (used[key(v)]) continue;
		used[key(v)] = true;
		chosen.push(v);
	}
	return chosen;
}

export function generate(rng, state) {
	state = state || {};
	const entry = pickUnseen(rng, CATALOG, state, (e) => e.desc);
	const { members, outsiders } = poolFor(entry);

	// Exactly ONE outsider plus three members — all distinct.
	const outsider = pickDistinct(rng, outsiders, [], 1)[0];
	const insideThree = pickDistinct(rng, members, [outsider], 3);
	const correct = outsider;
	const vecs = [correct, ...insideThree];

	// Deterministic Fisher-Yates shuffle.
	for (let i = vecs.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = vecs[i];
		vecs[i] = vecs[j];
		vecs[j] = tmp;
	}

	const rendered = vecs.map((v) => ({ text: `$\\left(${v.join(',\\ ')}\\right)$` }));
	const correctKey = key(correct);
	const correctIndex = vecs.findIndex((v) => key(v) === correctKey);
	const seed = JSON.stringify({ options: rendered, correctIndex, desc: entry.desc, dim: entry.dim });

	const prompt = `Which of the following vectors is NOT in $S = ${entry.desc}$?`;
	return { prompt, seed, options: rendered };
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
