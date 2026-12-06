// partial-derivative question type.
//
// Generates a polynomial of two variables built from a sum of monomial terms
// (a x^m y^n + b x^p + c y^q) and asks for one first partial derivative. The
// expected derivative is computed symbolically with mathjs from the expression
// stored in the seed, so `mark` stays a pure function of (seed, answer) and no
// answer is stored server-side.
//
// The student's answer is passed through `normalizeLatex` before comparison, so
// answers may be written in plain mathjs syntax (`24x^3`) or LaTeX (`\frac{24
// x^3}{1}`, `x^{3}`, `\left(...\right)`).
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`, `math` (mathjs) and `normalizeLatex`. The only exported
// surface is `generate` and `mark`.

function equivalent(user, expected) {
	try {
		const normalized = normalizeLatex(String(user ?? ''));
		return math.simplify(`(${expected}) - (${normalized})`).toString() === '0';
	} catch {
		return false;
	}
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

// One candidate: a two-variable polynomial and the variable to differentiate.
// The identity key combines the expression and the variable so the same
// question (same f and same variable) is never repeated within a run.
function choosePartial(rng) {
	const a = rng.int(1, 9);
	const m = rng.int(1, 4);
	const n = rng.int(1, 4);
	const b = rng.int(1, 9);
	const p = rng.int(1, 4);
	const c = rng.int(1, 9);
	const q = rng.int(1, 4);

	const xy = n === 1 ? `x^${m} y` : `x^${m} y^${n}`;
	const xTerm = p === 1 ? `${b} x` : `${b} x^${p}`;
	const yTerm = q === 1 ? `${c} y` : `${c} y^${q}`;
	const f = `${a} ${xy} + ${xTerm} + ${yTerm}`;

	const varName = rng.random() < 0.5 ? 'x' : 'y';
	return { key: `${f}|${varName}`, f, varName };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, choosePartial, 100);
	const f = cand.f;
	const varName = cand.varName;
	const seed = JSON.stringify({ f, var: varName });

	const symbol = varName === 'x' ? '\\partial x' : '\\partial y';
	const prompt = `Find $\\dfrac{\\partial f}{${symbol}}$ for $f(x,y) = ${f}$.`;

	return { prompt, seed };
}

export function mark(seed, answer) {
	const data = JSON.parse(seed);
	const f = data.f;
	const varName = data.var;
	let expected;
	try {
		expected = math.derivative(f, varName).toString();
	} catch {
		return { correct: false, marks: 0, maxMarks: 1, solution: 'Could not evaluate.' };
	}
	const correct = equivalent(String(answer ?? ''), expected);
	const symbol = varName === 'x' ? '\\partial x' : '\\partial y';
	return {
		correct,
		marks: correct ? 1 : 0,
		maxMarks: 1,
		solution: `$\\dfrac{\\partial f}{${symbol}} = ${expected}$`
	};
}
