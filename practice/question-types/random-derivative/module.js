// random-derivative question type.
//
// Generates a monomial `a x^n` and asks for its derivative. Answers are marked
// by algebraically comparing the user's expression to the expected one using
// the injected mathjs namespace (`math`), so any equivalent form is accepted
// (e.g. `24x^3`, `24*x^3`, `12*2x^3`, `x^3*24`, `(12*2)x^3`). `mark` remains a
// pure function of (seed, answer).
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng` and `math` (mathjs). The only exported surface is `generate`
// and `mark`.
//
// Within a run the sandbox threads a mutable, JSON-plain `state` object back
// into each `generate(rng, state)` call for this same question type. We use
// `state.used` (an array of `a`x`^`n keys) to reject monomials already seen this
// run, so a typical 5-question run does not repeat. The pool is only 8 * 12 =
// 96, so a bounded rejection loop over 200 tries virtually guarantees a fresh
// pick; if the pool were ever exhausted we simply accept the last candidate.

function pickUnseen(rng, state) {
	const used = Array.isArray(state.used) ? state.used : [];
	const usedSet = {};
	for (const k of used) usedSet[k] = true;
	let n;
	let a;
	let key;
	for (let i = 0; i < 200; i++) {
		n = rng.int(2, 9);
		a = rng.int(1, 12);
		key = a + 'x^' + n;
		if (!usedSet[key]) break;
	}
	used.push(key);
	state.used = used;
	return { a, n };
}

function monomialDerivative(a, n) {
	const coeff = a * n;
	const pow = n - 1;
	if (pow === 0) return { str: String(coeff), coeff, pow };
	if (pow === 1) return { str: `${coeff}x`, coeff, pow };
	return { str: `${coeff}x^${pow}`, coeff, pow };
}

// Equal-enough comparison: their difference must simplify to zero. Strictness
// is entirely up to the author — we just use mathjs here.
function equivalent(user, expected) {
	try {
		return math.simplify(`(${expected}) - (${user})`).toString() === '0';
	} catch {
		return false;
	}
}

export function generate(rng, state) {
	const picked = pickUnseen(rng, state || {});
	const a = picked.a;
	const n = picked.n;
	const seed = JSON.stringify({ a, n });
	const expected = monomialDerivative(a, n);
	const prompt = `Differentiate the following with respect to $x$:\n\n$$\\frac{d}{dx}\\left(${a}x^{${n}}\\right)$$`;
	return { prompt, seed };
}

export function mark(seed, answer) {
	const data = JSON.parse(seed);
	const a = data.a;
	const n = data.n;
	const expected = monomialDerivative(a, n).str;
	const correct = equivalent(String(answer ?? ''), expected);
	return {
		correct,
		marks: correct ? 1 : 0,
		maxMarks: 1,
		solution: `$\\frac{d}{dx}\\left(${a}x^{${n}}\\right) = ${expected}$`
	};
}
