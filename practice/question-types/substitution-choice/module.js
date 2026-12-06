// substitution-choice question type (multiple choice).
//
// Presents one integrand of the form dx/(root)^(3/2) and asks which pair of
// substitutions — one circular, one hyperbolic — removes the fractional power.
// The three root forms are the standard ones:
//   a^2 - x^2 -> circular x = a sin θ,  hyperbolic x = a tanh u
//   x^2 - a^2 -> circular x = a sec θ,  hyperbolic x = a cosh u
//   x^2 + a^2 -> circular x = a tan θ,  hyperbolic x = a sinh u
// Four options are built (correct pair + three mix-and-match wrong pairings),
// shuffled deterministically with the injected rng; the correct index is packed
// into the seed so `mark` is a pure function of (seed, answer).
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

const CASES = [
	{
		root: (a) => `a^2 - x^2`,
		integrand: (a) => `${a * a} - x^2`,
		circular: (a) => `x = ${a} \\sin\\theta`,
		hyperbolic: (a) => `x = ${a} \\tanh u`
	},
	{
		root: (a) => `x^2 - a^2`,
		integrand: (a) => `x^2 - ${a * a}`,
		circular: (a) => `x = ${a} \\sec\\theta`,
		hyperbolic: (a) => `x = ${a} \\cosh u`
	},
	{
		root: (a) => `x^2 + a^2`,
		integrand: (a) => `x^2 + ${a * a}`,
		circular: (a) => `x = ${a} \\tan\\theta`,
		hyperbolic: (a) => `x = ${a} \\sinh u`
	}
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

// One candidate: a case (root form) and a random `a`. The identity key combines
// both so an identical question never repeats within a run.
function chooseCase(rng) {
	const caseIdx = rng.int(0, CASES.length - 1);
	const a = rng.int(2, 6);
	const c = CASES[caseIdx];
	return { key: `${caseIdx},${a}`, caseIdx, a };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, chooseCase, 100);
	const caseIdx = cand.caseIdx;
	const a = cand.a;
	const c = CASES[caseIdx];

	const correctText = `\\left(${c.circular(a)}\\right),\\ \\left(${c.hyperbolic(a)}\\right)`;

	// Build the correct pair plus three distinct mix-and-match wrong pairings
	// (a different case's circular/hyperbolic substituted in).
	const wrongPairs = [];
	for (let k = 0; k < CASES.length && wrongPairs.length < 3; k++) {
		if (k === caseIdx) continue;
		const w = CASES[k];
		wrongPairs.push(`\\left(${w.circular(a)}\\right),\\ \\left(${w.hyperbolic(a)}\\right)`);
	}
	// If the wrong-pair pool is too small (should not happen with 3 cases),
	// top up with a same-case-but-flipped label to keep four options distinct.
	while (wrongPairs.length < 3) {
		wrongPairs.push(`\\left(${c.hyperbolic(a)}\\right),\\ \\left(${c.circular(a)}\\right)`);
	}

	const options = [correctText, ...wrongPairs.slice(0, 3)];

	// Deterministic Fisher-Yates shuffle.
	for (let i = options.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = options[i];
		options[i] = options[j];
		options[j] = tmp;
	}

	const correctIndex = options.indexOf(correctText);
	const rendered = options.map((o) => ({ text: `$${o}$` }));
	const seed = JSON.stringify({ options: rendered, correctIndex, caseIdx, a });

	const prompt =
		`To evaluate $\\displaystyle\\int \\frac{dx}{\\left(${c.integrand(a)}\\right)^{3/2}}$ ` +
		`which pair of substitutions (one circular, one hyperbolic) removes the fractional power?`;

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
