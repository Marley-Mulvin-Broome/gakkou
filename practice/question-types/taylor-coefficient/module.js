// taylor-coefficient question type (expression).
//
// Asks for the MacLaurin coefficient a_k of f(x) = e^(a x), where
// a_k = f^(k)(0)/k! = a^k / k!. The coefficient is computed exactly with
// integer arithmetic (a^k / k!, reduced by gcd) and the student's answer is
// compared via `normalizeLatex` + `math.simplify`, with a numeric fallback so
// an equivalent decimal also counts.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`, `math` and `normalizeLatex`. The only exported surface is
// `generate` and `mark`.

function gcd(a, b) {
	a = Math.abs(a);
	b = Math.abs(b);
	while (b) {
		const t = a % b;
		a = b;
		b = t;
	}
	return a || 1;
}

function factorial(n) {
	let r = 1;
	for (let i = 2; i <= n; i++) r *= i;
	return r;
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

function choose(rng) {
	const a = rng.int(2, 3);
	const k = rng.int(4, 6);
	return { key: `${a},${k}`, a, k };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, choose, 100);
	const { a, k } = cand;

	const num = Math.pow(a, k);
	const den = factorial(k);
	const g = gcd(num, den);
	const p = num / g;
	const q = den / g;

	const seed = JSON.stringify({ a, k, num, den });

	const prompt =
		`Let $f(x) = e^{${a}x}$. The MacLaurin series is ` +
		`$a_0 + a_1 x + a_2 x^2 + \\cdots + a_{${k}} x^{${k}} + \\cdots$. ` +
		`Find the coefficient $a_{${k}} = f^{(${k})}(0)/${k}!$. ` +
		`Enter the exact value.`;

	return { prompt, seed };
}

export function mark(seed, answer) {
	const data = JSON.parse(seed);
	const { num, den } = data;
	const user = String(answer ?? '');
	let correct = false;
	try {
		const normalized = normalizeLatex(user);
		correct = math.simplify(`(${normalized}) - (${num}/${den})`).toString() === '0';
	} catch {
		correct = false;
	}
	// Numeric fallback for an equivalent decimal.
	if (!correct) {
		try {
			const val = math.evaluate(user);
			correct = Math.abs(val - num / den) < 1e-12;
		} catch {
			correct = false;
		}
	}
	return {
		correct,
		marks: correct ? 1 : 0,
		maxMarks: 1,
		solution: `$a_{${data.k}} = ${num}/${den}$`
	};
}
