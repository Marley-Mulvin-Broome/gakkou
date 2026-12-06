// error-estimate question type (numeric).
//
// Generates T = a x^2 + b y^3, a point (x0, y0) and small measurement errors
// Δx, Δy. The expected answer is the linear (tangent-plane) estimate
//   ΔT ≈ T_x(x0,y0)·Δx + T_y(x0,y0)·Δy
// where T_x = 2a x0 and T_y = 3b y0^2. Floating-point deltas (0.1, 0.2, …) are
// compared with a small absolute tolerance.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng` and `math` (mathjs). The only exported surface is `generate`
// and `mark`.

const DELTAS = [0.1, 0.2, 0.05, 0.5];

function fmt(n) {
	return String(n);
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

// One candidate estimate problem. The identity key serialises the surface, the
// point and both measurement errors, i.e. everything that defines the question.
function chooseEstimate(rng) {
	const a = rng.int(1, 5);
	const b = rng.int(1, 5);
	const x0 = rng.int(1, 5);
	const y0 = rng.int(1, 5);
	const dx = DELTAS[rng.int(0, DELTAS.length - 1)];
	const dy = DELTAS[rng.int(0, DELTAS.length - 1)];

	return { key: `${a},${b},${x0},${y0},${dx},${dy}`, a, b, x0, y0, dx, dy };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, chooseEstimate, 100);
	const a = cand.a;
	const b = cand.b;
	const x0 = cand.x0;
	const y0 = cand.y0;
	const dx = cand.dx;
	const dy = cand.dy;

	const aCoef = a === 1 ? '' : `${a}`;
	const bCoef = b === 1 ? '' : `${b}`;
	const T = `${aCoef}x^2 + ${bCoef}y^3`;
	const seed = JSON.stringify({ a, b, x0, y0, dx, dy });

	const prompt =
		`For $T = ${T}$, estimate the change $\\Delta T$ when $x$ changes by ` +
		`$\\Delta x = ${fmt(dx)}$ and $y$ changes by $\\Delta y = ${fmt(dy)}$ ` +
		`at the point $(${x0}, ${y0})$. Use the linear estimate\n\n` +
		`$$\\Delta T \\approx \\dfrac{\\partial T}{\\partial x}\\,\\Delta x + ` +
		`\\dfrac{\\partial T}{\\partial y}\\,\\Delta y.$$`;

	return { prompt, seed };
}

export function mark(seed, answer) {
	const data = JSON.parse(seed);
	const a = data.a;
	const b = data.b;
	const x0 = data.x0;
	const y0 = data.y0;
	const dx = data.dx;
	const dy = data.dy;

	// T_x = 2a x ; T_y = 3b y^2.
	const expected = 2 * a * x0 * dx + 3 * b * y0 * y0 * dy;
	const got = typeof answer === 'number' ? answer : Number(answer);
	const correct =
		answer !== null &&
		answer !== undefined &&
		Number.isFinite(got) &&
		Math.abs(got - expected) < 1e-6 * Math.max(1, Math.abs(expected));

	return {
		correct,
		marks: correct ? 1 : 0,
		maxMarks: 1,
		solution: `$\\Delta T \\approx 2(${a})(${x0})(${dx}) + 3(${b})(${y0})^2(${dy}) = ${expected}$`
	};
}
