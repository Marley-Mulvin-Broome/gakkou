// chain-rule question type (multivariable chain rule).
//
// Generates z = a x^p y^q with x = t^r, y = t^s. Because x and y are powers of
// t, dz/dt is a single monomial in t. The expected result is derived robustly by
// substituting x(t) and y(t) into z and simplifying with mathjs, so no answer
// is stored server-side and `mark` stays pure in (seed, answer).
//
//   dz/dt = f_x·x'(t) + f_y·y'(t)
//         = a p x^(p-1) y^q (r t^(r-1)) + a q x^p y^(q-1) (s t^(s-1))
//
// The prompt asks for the answer in terms of t only; an answer left in terms of
// x and y is not equivalent to the t-monomial and is marked incorrect.
//
// The student's answer is passed through `normalizeLatex` before comparison, so
// answers may be written in plain mathjs syntax (`24t^3`) or LaTeX (`\frac{24
// t^3}{1}`, `t^{3}`, `\left(...\right)`).
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`, `math` (mathjs) and `normalizeLatex`. The only exported
// surface is `generate` and `mark`.

function powStr(base, exp) {
	return exp === 1 ? base : `${base}^${exp}`;
}

function equivalent(user, expected) {
	try {
		const normalized = normalizeLatex(String(user ?? ''));
		return math.simplify(`(${expected}) - (${normalized})`).toString() === '0';
	} catch {
		return false;
	}
}

// Build z as an explicit function of t (via x(t), y(t)) and differentiate it
// with mathjs. This is the authoritative expected answer (never hand-derived).
function buildExpected(a, p, q, r, s) {
	const xT = powStr('t', r);
	const yT = powStr('t', s);
	const composite = `(${a}) * (${xT})^${p} * (${yT})^${q}`;
	return math.derivative(composite, 't').toString();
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

// One candidate chain-rule problem. The identity key serialises every parameter
// that defines the composite (a, p, q, r, s), so an identical question is never
// repeated within a run.
function chooseChain(rng) {
	const a = rng.int(1, 9);
	const p = rng.int(1, 3);
	const q = rng.int(1, 3);
	const r = rng.int(1, 3);
	const s = rng.int(1, 3);
	return { key: `${a},${p},${q},${r},${s}`, a, p, q, r, s };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, chooseChain, 100);
	const a = cand.a;
	const p = cand.p;
	const q = cand.q;
	const r = cand.r;
	const s = cand.s;

	const seed = JSON.stringify({ a, p, q, r, s });

	const aCoef = a === 1 ? '' : `${a}`;
	const z = `${aCoef}${powStr('x', p)} ${powStr('y', q)}`;
	const xT = powStr('t', r);
	const yT = powStr('t', s);

	const prompt =
		`Given $z = ${z}$, $x = ${xT}$, $y = ${yT}$, find $\\dfrac{dz}{dt}$ ` +
		`(express your answer in terms of $t$ only).`;

	return { prompt, seed };
}

export function mark(seed, answer) {
	const data = JSON.parse(seed);
	const a = data.a;
	const p = data.p;
	const q = data.q;
	const r = data.r;
	const s = data.s;

	let expected;
	try {
		expected = buildExpected(a, p, q, r, s);
	} catch {
		return { correct: false, marks: 0, maxMarks: 1, solution: 'Could not evaluate.' };
	}

	const correct = equivalent(String(answer ?? ''), expected);
	return {
		correct,
		marks: correct ? 1 : 0,
		maxMarks: 1,
		solution: `$\\dfrac{dz}{dt} = ${expected}$`
	};
}
