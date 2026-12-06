// product-to-sum-identity question type (multiple choice).
//
// Presents an integral of a product of two trig functions, ∫ f(m x) g(n x) dx,
// and asks which product-to-sum identity applies. The pair type is one of
// sin·sin, sin·cos or cos·cos with random small integer frequencies m, n. Four
// options are offered: the three genuine identities plus one plausible mis-mix
// (a wrong-frequency variant of the correct identity). The correct identity
// depends only on the pair type. Options are shuffled deterministically and the
// correct index is packed into the seed, so `mark` is pure.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

const PAIRS = [
	{ type: 'ss', f: 'sin', g: 'sin' },
	{ type: 'sc', f: 'sin', g: 'cos' },
	{ type: 'cc', f: 'cos', g: 'cos' }
];

// The identity text for each pair type, in terms of a symbolic (m, n). The
// actual question substitutes concrete integers, but the distractors need the
// other two genuine identities too, so we keep them parameterised.
function identityText(type, f, g, m, n) {
	const mStr = `${m}`;
	const nStr = `${n}`;
	const fg = `\\${f}(${mStr}x) \\${g}(${nStr}x)`;
	if (type === 'ss') {
		return `${fg} = \\frac{1}{2}\\left[\\cos\\left((${mStr}-${nStr})x\\right) - \\cos\\left((${mStr}+${nStr})x\\right)\\right]`;
	}
	if (type === 'sc') {
		return `${fg} = \\frac{1}{2}\\left[\\sin\\left((${mStr}+${nStr})x\\right) + \\sin\\left((${mStr}-${nStr})x\\right)\\right]`;
	}
	return `${fg} = \\frac{1}{2}\\left[\\cos\\left((${mStr}-${nStr})x\\right) + \\cos\\left((${mStr}+${nStr})x\\right)\\right]`;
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

function choosePair(rng) {
	const pairIdx = rng.int(0, PAIRS.length - 1);
	const m = rng.int(2, 5);
	const n = rng.int(2, 5);
	if (m === n) {
		// Avoid a degenerate (m - n) = 0 term in the identity; bump n.
		return choosePair(rng);
	}
	const p = PAIRS[pairIdx];
	return { key: `${pairIdx},${m},${n}`, pairIdx, m, n };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, choosePair, 100);
	const pairIdx = cand.pairIdx;
	const m = cand.m;
	const n = cand.n;
	const p = PAIRS[pairIdx];

	const correctText = identityText(p.type, p.f, p.g, m, n);

	// Distractors: the other two genuine identities + one wrong-frequency
	// mis-mix (the correct identity but with frequencies swapped).
	const distractors = [];
	for (let k = 0; k < PAIRS.length; k++) {
		if (k === pairIdx) continue;
		const q = PAIRS[k];
		distractors.push(identityText(q.type, q.f, q.g, m, n));
	}
	distractors.push(identityText(p.type, p.f, p.g, n, m));

	const options = [correctText, ...distractors.slice(0, 3)];

	// Deterministic Fisher-Yates shuffle.
	for (let i = options.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = options[i];
		options[i] = options[j];
		options[j] = tmp;
	}

	const correctIndex = options.indexOf(correctText);
	const rendered = options.map((o) => ({ text: `$${o}$` }));
	const seed = JSON.stringify({ options: rendered, correctIndex, pairIdx, m, n });

	const integrand = `\\${p.f}(${m}x) \\${p.g}(${n}x)`;
	const prompt = `Which product-to-sum identity applies to $\\displaystyle\\int ${integrand}\\,dx$?`;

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
