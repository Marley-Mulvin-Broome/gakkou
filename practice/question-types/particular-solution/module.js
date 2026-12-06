// particular-solution question type (multiple choice).
//
// Presents a non-homogeneous ODE y'' + A y' + B y = C x + D (B != 0) and asks
// for a particular solution y_p. The problem is generated backwards from a
// clean integer answer: pick y_p = m x + n and coefficients A, B, then set
// C = B*m and D = A*m + B*n so the guess y_p = m x + n works exactly. Three
// distractors perturb m and n. Options are shuffled deterministically; the
// correct index is packed into the seed so `mark` is pure.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

function fmtPoly(m, n) {
	const parts = [];
	if (m !== 0) {
		const c = m === 1 ? '' : m === -1 ? '-' : `${m}`;
		parts.push(`${c}x`);
	}
	if (n !== 0) {
		const sign = parts.length === 0 ? (n < 0 ? '-' : '') : n < 0 ? ' - ' : ' + ';
		parts.push(`${sign}${Math.abs(n)}`);
	}
	return parts.length ? parts.join('') : '0';
}

function key(m, n) {
	return `${m}|${n}`;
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
	const A = rng.int(-4, 4);
	const B = rng.int(1, 4) * (rng.int(0, 1) ? 1 : -1);
	if (B === 0) return choose(rng);
	const m = rng.int(1, 4) * (rng.int(0, 1) ? 1 : -1);
	const n = rng.int(-4, 4);
	return { key: `${A},${B},${m},${n}`, A, B, m, n };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, choose, 100);
	const { A, B, m, n } = cand;

	const C = B * m;
	const D = A * m + B * n;

	const correct = { m, n, text: fmtPoly(m, n) };
	const candidates = [
		{ m, n: n + 1 },
		{ m: m + 1, n },
		{ m: -m, n },
		{ m, n: -n },
		{ m: m - 1, n: n + 1 }
	];

	const seen = new Set([key(m, n)]);
	const distractors = [];
	for (const c of candidates) {
		if (!seen.has(key(c.m, c.n))) {
			seen.add(key(c.m, c.n));
			distractors.push({ ...c, text: fmtPoly(c.m, c.n) });
		}
		if (distractors.length === 3) break;
	}

	const options = [correct, ...distractors];
	for (let i = options.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = options[i];
		options[i] = options[j];
		options[j] = tmp;
	}
	const correctIndex = options.findIndex((o) => o.m === m && o.n === n);
	const rendered = options.map((o) => ({ text: `$y_p = ${o.text}$` }));

	const seed = JSON.stringify({ options: rendered, correctIndex });

	const aTerm = `${A}y'`;
	const bTerm = `${B}y`;
	const rhs = `${C}x + ${D}`;
	const prompt =
		`Find a particular solution $y_p(x)$ of $y'' ${A < 0 ? '-' : '+'} ${Math.abs(A)}y' ` +
		`${B < 0 ? '-' : '+'} ${Math.abs(B)}y = ${rhs}$.`;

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
