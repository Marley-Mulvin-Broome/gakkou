// eigenvalue question type (multiple choice).
//
// Generates a quadratic characteristic polynomial with integer roots r1, r2 by
// building it backwards: p(λ) = λ^2 + a λ + b where a = -(r1+r2) and b = r1*r2.
// Asks for the eigenvalues (the two roots). Options are {root, root} sets with
// distractors perturbing the roots/signs. The correct index is packed into the
// seed so `mark` is pure.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

function polyText(a, b) {
	let s = '\\lambda^2';
	if (a !== 0) {
		s += a < 0 ? ` - ${Math.abs(a)}\\lambda` : ` + ${a}\\lambda`;
	}
	if (b !== 0) {
		s += b < 0 ? ` - ${Math.abs(b)}` : ` + ${b}`;
	}
	return `${s} = 0`;
}

function setKey(r1, r2) {
	return [r1, r2].sort((x, y) => x - y).join(',');
}

function setText(r1, r2) {
	return `\\{${r1}, ${r2}\\}`;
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
	let r1 = rng.int(-5, 5);
	let r2 = rng.int(-5, 5);
	if (r1 === r2) r2 = r1 + 1;
	return { key: setKey(r1, r2), r1, r2 };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, choose, 100);
	const { r1, r2 } = cand;
	const a = -(r1 + r2);
	const b = r1 * r2;

	const correct = { r1, r2, text: `$\\{${r1}, ${r2}\\}$` };

	const candidates = [
		{ r1: r1 + 1, r2 },
		{ r1, r2: r2 + 1 },
		{ r1: -r1, r2: -r2 },
		{ r1: r1 + 1, r2: r2 + 1 },
		{ r1: -r1, r2 }
	];

	const seen = new Set([setKey(r1, r2)]);
	const distractors = [];
	for (const c of candidates) {
		const k = setKey(c.r1, c.r2);
		if (seen.has(k)) continue;
		seen.add(k);
		distractors.push({ r1: c.r1, r2: c.r2, text: `$\\{${c.r1}, ${c.r2}\\}$` });
		if (distractors.length === 3) break;
	}

	const options = [correct, ...distractors];
	for (let i = options.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = options[i];
		options[i] = options[j];
		options[j] = tmp;
	}
	const correctIndex = options.findIndex((o) => setKey(o.r1, o.r2) === setKey(r1, r2));
	const rendered = options.map((o) => ({ text: o.text }));

	const seed = JSON.stringify({ options: rendered, correctIndex });

	const prompt =
		`A $2\\times 2$ matrix has characteristic polynomial ` +
		`$p(\\lambda) = ${polyText(a, b)}$. What are its eigenvalues?`;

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
