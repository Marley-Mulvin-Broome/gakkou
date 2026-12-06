// partial-derivative-value question type.
//
// Generates a single-monomial function f(x,y) = a x^m y^n, a point (x0, y0)
// with small positive integer coordinates, and a variable to differentiate.
// The expected value is a partial derivative evaluated at the point; because
// all inputs are small integers the result is an exact integer.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng` and `math` (mathjs). The only exported surface is `generate`
// and `mark`.

function term(a, m, n) {
	const xs = m === 1 ? 'x' : `x^${m}`;
	const ys = n === 1 ? 'y' : `y^${n}`;
	return `${a} ${xs} ${ys}`;
}

// Pick a value not yet used this run (state.used). `choose(rng)` builds a
// candidate and returns { key, ... } ; exhausted space falls back to any candidate.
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

// One candidate monomial-with-point. The identity key serialises all parameters
// that define the question, so an identical evaluation is never repeated.
function chooseValue(rng) {
	const a = rng.int(1, 9);
	const m = rng.int(1, 4);
	const n = rng.int(1, 4);
	const x0 = rng.int(1, 5);
	const y0 = rng.int(1, 5);
	const varName = rng.random() < 0.5 ? 'x' : 'y';

	return {
		key: `${a},${m},${n},${x0},${y0},${varName}`,
		a,
		m,
		n,
		x0,
		y0,
		varName
	};
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, chooseValue, 100);
	const a = cand.a;
	const m = cand.m;
	const n = cand.n;
	const x0 = cand.x0;
	const y0 = cand.y0;
	const varName = cand.varName;

	const f = term(a, m, n);
	const seed = JSON.stringify({ a, m, n, x0, y0, var: varName });

	const symbol = varName === 'x' ? '\\partial x' : '\\partial y';
	const prompt = `Find the value of $\\dfrac{\\partial f}{${symbol}}$ at the point $(${x0}, ${y0})$ for $f(x,y) = ${f}$.`;

	return { prompt, seed };
}

export function mark(seed, answer) {
	const data = JSON.parse(seed);
	const a = data.a;
	const m = data.m;
	const n = data.n;
	const x0 = data.x0;
	const y0 = data.y0;
	const varName = data.var;

	// f_x = a m x^(m-1) y^n ; f_y = a n x^m y^(n-1).
	const expected =
		varName === 'x' ? a * m * x0 ** (m - 1) * y0 ** n : a * n * x0 ** m * y0 ** (n - 1);

	const got = typeof answer === 'number' ? answer : Number(answer);
	const correct =
		answer !== null &&
		answer !== undefined &&
		Number.isFinite(got) &&
		Math.abs(got - expected) < 1e-9 * Math.max(1, Math.abs(expected));

	return {
		correct,
		marks: correct ? 1 : 0,
		maxMarks: 1,
		solution: `$${expected}$`
	};
}
