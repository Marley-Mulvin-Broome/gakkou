// pascals-expansion question type (expression).
//
// Asks the student to expand (1 - u^2)^k for k in {2,3,4,5} using Pascal's
// triangle. The expanded polynomial is computed programmatically: the j-th term
// is (-1)^j * C(k, j) * u^(2j), for j = 0..k. Binomial coefficients come from a
// hard-coded Pascal-row table (k <= 5). The student's answer is compared to the
// expected polynomial with `math.simplify`, so factored/reordered forms are
// accepted.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`, `math` and `normalizeLatex`. The only exported surface is
// `generate` and `mark`.

const PASCAL = [
	[1],
	[1, 1],
	[1, 2, 1],
	[1, 3, 3, 1],
	[1, 4, 6, 4, 1],
	[1, 5, 10, 10, 5, 1]
];

function equivalent(user, expected) {
	try {
		const normalized = normalizeLatex(String(user ?? ''));
		return math.simplify(`(${expected}) - (${normalized})`).toString() === '0';
	} catch {
		return false;
	}
}

// Build the expanded polynomial for (1 - u^2)^k as a mathjs-parsable string.
function expansionFor(k) {
	const row = PASCAL[k];
	const terms = [];
	for (let j = 0; j <= k; j++) {
		const coef = (j % 2 === 0 ? 1 : -1) * row[j];
		const pow = 2 * j;
		const coefStr = coef === 1 && pow !== 0 ? '' : coef === -1 && pow !== 0 ? '-' : `${coef}`;
		const uTerm = pow === 0 ? '' : pow === 1 ? 'u' : `u^${pow}`;
		const term = coefStr + uTerm;
		terms.push(term);
	}
	return terms.join(' + ').replace(/\+ -/g, '- ');
}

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

function chooseK(rng) {
	const k = rng.int(2, 5);
	return { key: `${k}`, k };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, chooseK, 100);
	const k = cand.k;
	const seed = JSON.stringify({ k });

	const prompt = `Expand $(1 - u^2)^{${k}}$ using Pascal's triangle.`;

	return { prompt, seed };
}

export function mark(seed, answer) {
	const data = JSON.parse(seed);
	const k = data.k;
	const expected = expansionFor(k);
	const correct = equivalent(String(answer ?? ''), expected);
	return {
		correct,
		marks: correct ? 1 : 0,
		maxMarks: 1,
		solution: `$(1 - u^2)^{${k}} = ${expected}$`
	};
}
