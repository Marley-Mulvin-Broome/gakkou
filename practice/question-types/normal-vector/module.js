// normal-vector question type (multiple choice).
//
// Generates a surface z = a x^2 + b y^2 and a point (x0, y0). A normal vector
// to the tangent plane at that point is (f_x, f_y, -1) = (2a x0, 2b y0, -1).
// Four distinct options are built (correct + three distractors) and shuffled
// deterministically with the injected rng; the correct index is packed in the
// seed so `mark` is a pure function of (seed, answer).
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng` and `math` (mathjs). The only exported surface is `generate`
// and `mark`.

function vecText(x, y, z) {
	return `\\left(${x},\\ ${y},\\ ${z}\\right)`;
}

function vecKey(x, y, z) {
	return `${x}|${y}|${z}`;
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

// One candidate surface + point. The identity key is the surface and point
// (a, b, x0, y0); the options and their shuffle are derived deterministically.
function chooseSurface(rng) {
	const a = rng.int(1, 5);
	const b = rng.int(1, 5);
	const x0 = rng.int(1, 4);
	const y0 = rng.int(1, 4);

	const n1 = 2 * a * x0;
	const n2 = 2 * b * y0;
	const correct = [n1, n2, -1];
	const correctKey = vecKey(n1, n2, -1);

	// Candidate distractors, in deterministic priority order. Distinct option
	// strings are selected; collisions and duplicates are dropped.
	const candidates = [
		[-n1, n2, -1],
		[n1, -n2, -1],
		[n1, n2, 1],
		[n2, n1, -1],
		[n1, n2, -2],
		[n1 + 1, n2, -1],
		[n1, n2 + 1, -1],
		[n1, n2, 0],
		[-n1, -n2, -1]
	];

	const seen = new Set([correctKey]);
	const distractors = [];
	for (const c of candidates) {
		const key = vecKey(c[0], c[1], c[2]);
		if (seen.has(key)) continue;
		seen.add(key);
		distractors.push(c);
		if (distractors.length === 3) break;
	}

	const options = [correct, ...distractors.slice(0, 3)];

	// Deterministic Fisher-Yates shuffle.
	for (let i = options.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = options[i];
		options[i] = options[j];
		options[j] = tmp;
	}

	const correctIndex = options.findIndex((o) => vecKey(o[0], o[1], o[2]) === correctKey);
	const rendered = options.map((o) => ({ text: `$${vecText(o[0], o[1], o[2])}$` }));

	return { key: `${a},${b},${x0},${y0}`, a, b, x0, y0, rendered, correctIndex };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, chooseSurface, 100);
	const a = cand.a;
	const b = cand.b;
	const x0 = cand.x0;
	const y0 = cand.y0;
	const rendered = cand.rendered;
	const seed = JSON.stringify({ options: rendered, correctIndex: cand.correctIndex });

	const aCoef = a === 1 ? '' : `${a}`;
	const bCoef = b === 1 ? '' : `${b}`;
	const prompt = `The surface $z = ${aCoef}x^2 + ${bCoef}y^2$ has a tangent plane at $P(${x0}, ${y0})$. Which of the following is a normal vector to that tangent plane?`;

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
