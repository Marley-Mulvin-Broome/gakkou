// closure-property question type (multiple choice).
//
// Asks which of four candidate sets is closed under addition (or scalar
// multiplication). Closure is driven entirely by the catalog's `closedAdd` /
// `closedScalar` booleans: the correct option is a set that HAS the property and
// the three distractors are sets that genuinely LACK it. Every boolean below is
// mathematically verified (the unit test re-checks a sample).
//
// Options are shuffled deterministically with the injected rng and the correct
// index is packed into the seed, so `mark` is a pure function of (seed, answer).
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

// Each entry: LaTeX set description plus its closure booleans. zeroInS is
// recorded for completeness/context but not needed for scoring.
const CATALOG = [
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = 2x\\}',
		closedAdd: true,
		closedScalar: true,
		zeroInS: true
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y = 0\\}',
		closedAdd: true,
		closedScalar: true,
		zeroInS: true
	},
	{
		desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid x + y + z = 0\\}',
		closedAdd: true,
		closedScalar: true,
		zeroInS: true
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid xy \\ge 0\\}',
		closedAdd: false,
		closedScalar: true,
		zeroInS: true
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\ge 0,\\ y \\ge 0\\}',
		closedAdd: true,
		closedScalar: false,
		zeroInS: true
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 + y^2 = 1\\}',
		closedAdd: false,
		closedScalar: false,
		zeroInS: false
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = x^2\\}',
		closedAdd: false,
		closedScalar: false,
		zeroInS: true
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y = 1\\}',
		closedAdd: false,
		closedScalar: false,
		zeroInS: false
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\ge 0\\}',
		closedAdd: true,
		closedScalar: false,
		zeroInS: true
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x = 0\\}',
		closedAdd: true,
		closedScalar: true,
		zeroInS: true
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x = 1\\}',
		closedAdd: false,
		closedScalar: false,
		zeroInS: false
	},
	{
		desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid z = x + y\\}',
		closedAdd: true,
		closedScalar: true,
		zeroInS: true
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = -x\\}',
		closedAdd: true,
		closedScalar: true,
		zeroInS: true
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x = y\\}',
		closedAdd: true,
		closedScalar: true,
		zeroInS: true
	},
	{
		desc: '\\{(x,y,z) \\in \\mathbb{R}^3 \\mid y = 0\\}',
		closedAdd: true,
		closedScalar: true,
		zeroInS: true
	},
	{
		desc: '\\{p \\in P_2(\\mathbb{R}) \\mid p(0) = 0\\}',
		closedAdd: true,
		closedScalar: true,
		zeroInS: true
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y \\ge 0\\}',
		closedAdd: true,
		closedScalar: false,
		zeroInS: true
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x + y \\ge 0\\}',
		closedAdd: true,
		closedScalar: false,
		zeroInS: true
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x \\le 0,\\ y \\le 0\\}',
		closedAdd: true,
		closedScalar: false,
		zeroInS: true
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid x^2 = y^2\\}',
		closedAdd: false,
		closedScalar: true,
		zeroInS: true
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = x^3\\}',
		closedAdd: false,
		closedScalar: false,
		zeroInS: true
	},
	{
		desc: '\\{(x,y) \\in \\mathbb{R}^2 \\mid y = 1\\}',
		closedAdd: false,
		closedScalar: false,
		zeroInS: false
	},
	{
		desc: '\\{p \\in P_2(\\mathbb{R}) \\mid p(0) = 1\\}',
		closedAdd: false,
		closedScalar: false,
		zeroInS: false
	}
];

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
	const property = rng.random() < 0.5 ? 'addition' : 'scalar multiplication';
	const propertyKey = property === 'addition' ? 'closedAdd' : 'closedScalar';
	const otherKey = property === 'addition' ? 'closedScalar' : 'closedAdd';

	// Exactly one option HAS the property; three do NOT.
	const correctPool = CATALOG.filter((e) => e[propertyKey] === true);
	const distractorPool = CATALOG.filter((e) => e[propertyKey] === false);
	// Prefer distractors that also lack the *other* closure (the "neither"
	// family) for variety, then top up with sets that merely lack this one.
	const strong = distractorPool.filter((e) => e[otherKey] === false);
	const weak = distractorPool.filter((e) => e[otherKey] === true);

	const correct = pickUnseen(rng, correctPool, state, (e) => e.desc);

	// Descs already shown as an option earlier in the run; prefer fresh ones.
	const shown = Array.isArray(state.options) ? state.options : [];
	const shownSet = {};
	for (const d of shown) shownSet[d] = true;
	const unseenStrong = strong.filter((e) => !shownSet[e.desc]);
	const unseenWeak = weak.filter((e) => !shownSet[e.desc]);
	const useStrong = unseenStrong.length > 0 ? unseenStrong : strong;
	const useWeak = unseenWeak.length > 0 ? unseenWeak : weak;

	const chosenDistractors = [];
	const used = {};
	used[correct.desc] = true;
	for (const pool of [useStrong, useWeak]) {
		let guard = 0;
		while (chosenDistractors.length < 3 && guard < 1000) {
			guard++;
			const entry = pool[rng.int(0, pool.length - 1)];
			if (used[entry.desc]) continue;
			used[entry.desc] = true;
			chosenDistractors.push(entry);
		}
		if (chosenDistractors.length === 3) break;
	}
	// Safety net: never let preference-filtering leave us short of 3.
	let guard = 0;
	while (chosenDistractors.length < 3 && guard < 1000) {
		guard++;
		const entry = distractorPool[rng.int(0, distractorPool.length - 1)];
		if (used[entry.desc]) continue;
		used[entry.desc] = true;
		chosenDistractors.push(entry);
	}

	const entries = [correct, ...chosenDistractors.slice(0, 3)];
	shuffle(rng, entries);

	const options = entries.map((e) => ({ text: `$${e.desc}$` }));
	const correctIndex = entries.indexOf(correct);
	const seed = JSON.stringify({ options, correctIndex, property, propertyKey });

	// Remember every desc shown as an option so later questions in the run
	// minimise option overlap.
	const shownDescs = options.map((o) => o.text.replace(/^\$/, '').replace(/\$$/, ''));
	state.options = shown.concat(shownDescs);

	const prompt = `Which of the following sets is closed under ${property}?`;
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
