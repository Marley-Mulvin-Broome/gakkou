// product-to-sum-result question type (expression).
//
// Asks for the antiderivative of a product of two trig functions,
// ∫ f(m x) g(n x) dx. The expected antiderivative is computed with a small
// hand-rolled formula (mathjs cannot integrate symbolically), and the student's
// answer is compared to it with `math.simplify` so equivalent reorderings and
// factored forms are accepted.
//
//   sin(mx) sin(nx):  sin((m-n)x)/(2(m-n)) - sin((m+n)x)/(2(m+n))
//   sin(mx) cos(nx): -cos((m-n)x)/(2(m-n)) - cos((m+n)x)/(2(m+n))
//   cos(mx) cos(nx):  sin((m-n)x)/(2(m-n)) + sin((m+n)x)/(2(m+n))
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`, `math` and `normalizeLatex`. The only exported surface is
// `generate` and `mark`.

const PAIRS = [
	{ type: 'ss', f: 'sin', g: 'sin' },
	{ type: 'sc', f: 'sin', g: 'cos' },
	{ type: 'cc', f: 'cos', g: 'cos' }
];

function equivalent(user, expected) {
	try {
		const normalized = normalizeLatex(String(user ?? ''));
		return math.simplify(`(${expected}) - (${normalized})`).toString() === '0';
	} catch {
		return false;
	}
}

// Hand-rolled antiderivative string for a pair type and frequencies m, n.
function expectedFor(type, m, n) {
	const dmnTerm = `(${m} - ${n})`;
	const dmnD = 2 * (m - n);

	const plus = `(${m} + ${n})`;
	const plusD = 2 * (m + n);

	if (type === 'ss') {
		const a = `sin(${dmnTerm}*x)/(${dmnD})`;
		const b = `sin(${plus}*x)/(${plusD})`;
		return `${a} - ${b}`;
	}
	if (type === 'sc') {
		const a = `-cos(${dmnTerm}*x)/(${dmnD})`;
		const b = `cos(${plus}*x)/(${plusD})`;
		return `${a} - ${b}`;
	}
	const a = `sin(${dmnTerm}*x)/(${dmnD})`;
	const b = `sin(${plus}*x)/(${plusD})`;
	return `${a} + ${b}`;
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
	if (m === n) return choosePair(rng);
	const p = PAIRS[pairIdx];
	return { key: `${pairIdx},${m},${n}`, pairIdx, m, n };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, choosePair, 100);
	const pairIdx = cand.pairIdx;
	const m = cand.m;
	const n = cand.n;
	const p = PAIRS[pairIdx];

	const seed = JSON.stringify({ pairIdx, m, n });
	const integrand = `\\${p.f}(${m}x) \\${p.g}(${n}x)`;

	const prompt =
		`Evaluate $\\displaystyle\\int ${integrand}\\,dx$. ` +
		`Express your answer in terms of $x$ (ignore the constant of integration).`;

	return { prompt, seed };
}

export function mark(seed, answer) {
	const data = JSON.parse(seed);
	const type = PAIRS[data.pairIdx].type;
	const m = data.m;
	const n = data.n;
	const expected = expectedFor(type, m, n);
	const correct = equivalent(String(answer ?? ''), expected);
	return {
		correct,
		marks: correct ? 1 : 0,
		maxMarks: 1,
		solution: `$\\int = ${expected} + C$`
	};
}
