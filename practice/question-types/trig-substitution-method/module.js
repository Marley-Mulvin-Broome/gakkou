// trig-substitution-method question type (multiple choice).
//
// Presents ∫ sin^m x cos^n x dx where exactly one of m, n is odd and asks which
// u-substitution (and du) to use. The correct answer depends on which power is
// odd:
//   sin power odd -> u = cos x, du = -sin x dx
//   cos power odd -> u = sin x, du =  cos x dx
// Four options (the two correct directions plus two wrong-sign/wrong-variable
// variants) are shuffled deterministically; the correct index is packed into the
// seed so `mark` is pure.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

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

// One candidate: powers m (of sin) and n (of cos) where exactly one is odd.
function choosePowers(rng) {
	let m = rng.int(1, 6);
	let n = rng.int(1, 6);
	while ((m % 2 === 1) === (n % 2 === 1)) {
		m = rng.int(1, 6);
		n = rng.int(1, 6);
	}
	return { key: `${m},${n}`, m, n };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, choosePowers, 100);
	const m = cand.m;
	const n = cand.n;

	// Exactly one of m, n is odd.
	const sinOdd = m % 2 === 1;

	const correctText = sinOdd
		? '$u = \\cos x,\\ du = -\\sin x\\,dx$'
		: '$u = \\sin x,\\ du = \\cos x\\,dx$';

	const distractors = sinOdd
		? [
				'$u = \\sin x,\\ du = \\cos x\\,dx$',
				'$u = \\cos x,\\ du = \\sin x\\,dx$',
				'$u = \\sin x,\\ du = -\\cos x\\,dx$'
			]
		: [
				'$u = \\cos x,\\ du = -\\sin x\\,dx$',
				'$u = \\sin x,\\ du = -\\cos x\\,dx$',
				'$u = \\cos x,\\ du = \\sin x\\,dx$'
			];

	const options = [correctText, ...distractors];

	// Deterministic Fisher-Yates shuffle.
	for (let i = options.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = options[i];
		options[i] = options[j];
		options[j] = tmp;
	}

	const correctIndex = options.indexOf(correctText);
	const rendered = options.map((o) => ({ text: o }));
	const seed = JSON.stringify({ options: rendered, correctIndex, m, n });

	const prompt =
		`To evaluate $\\displaystyle\\int \\sin^${m} x \\cos^${n} x\\,dx$, ` +
		`which substitution should you use (and what is $du$)?`;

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
