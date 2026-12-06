// trig-antiderivative question type (expression).
//
// Drills the two basic trig antiderivatives that underpin every product-to-sum
// and sin^m cos^n question on Lab Test 1:
//     ∫ sin(kx) dx = -1/k cos(kx)
//     ∫ cos(kx) dx = +1/k sin(kx)
//
// The minus sign on the sin -> cos direction is the single most common slip, so
// this type isolates it. `generate` picks a random function (sin or cos) and a
// small positive coefficient k, and `mark` compares the student's expression to
// the expected antiderivative via mathjs simplify. No +C is required; the
// comparison is symbolic so constant terms are ignored only when both sides are
// exactly equal after simplify (a stray constant would still simplify away —
// acceptable for this drill, which targets the 1/k and the sign).
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`, `math` (mathjs) and `normalizeLatex`.

function equivalent(user, expected) {
	try {
		const normalized = normalizeLatex(String(user ?? ''));
		return math.simplify(`(${expected}) - (${normalized})`).toString() === '0';
	} catch {
		return false;
	}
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

// One candidate: a trig function (sin or cos) and a coefficient k in [1,6].
function chooseIntegral(rng) {
	const isCos = rng.random() < 0.5;
	const k = rng.int(1, 6);
	const fn = isCos ? 'cos' : 'sin';
	return { key: `${fn},${k}`, fn, k };
}

// Expected antiderivative as a mathjs-parsable string (no "+ C").
function buildExpected(fn, k) {
	if (fn === 'cos') return `(1/${k}) * sin(${k}*x)`;
	return `-(1/${k}) * cos(${k}*x)`;
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, chooseIntegral, 100);
	const fn = cand.fn;
	const k = cand.k;
	const seed = JSON.stringify({ fn, k });

	const kStr = k === 1 ? '' : `${k}`;
	const prompt = `Find $\\int ${fn}(${kStr}x)\\,dx$ (enter the antiderivative, no $+C$).`;

	return { prompt, seed };
}

export function mark(seed, answer) {
	const data = JSON.parse(seed);
	const fn = data.fn;
	const k = data.k;
	const expected = buildExpected(fn, k);
	const correct = equivalent(String(answer ?? ''), expected);
	return {
		correct,
		marks: correct ? 1 : 0,
		maxMarks: 1,
		solution: `$\\int ${fn}(${k}x)\\,dx = ${expected} + C$`
	};
}
