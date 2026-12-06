// diagonalise question type (multiple choice).
//
// Presents two eigenvalue/eigenvector pairs (λ1, v1) and (λ2, v2) of a 2x2
// matrix A and asks for M and D such that A = M D M^-1, where M has the
// eigenvectors as columns and D has the eigenvalues on the diagonal. Options are
// [M, D] pairs; distractors swap the eigenvector columns, swap the eigenvalues,
// or negate an eigenvector component. The correct index is packed into the seed
// so `mark` is pure.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

function mat2(a, b, c, d) {
	return `\\begin{pmatrix} ${a} & ${b} \\\\ ${c} & ${d} \\end{pmatrix}`;
}

function optText(v1x, v1y, v2x, v2y, l1, l2) {
	const M = mat2(v1x, v2x, v1y, v2y);
	const D = mat2(l1, 0, 0, l2);
	return `$M = ${M},\\ D = ${D}$`;
}

function key(v1x, v1y, v2x, v2y, l1, l2) {
	return `${v1x}|${v1y}|${v2x}|${v2y}|${l1}|${l2}`;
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
	const v1x = rng.int(-4, 4);
	const v1y = rng.int(-4, 4);
	const v2x = rng.int(-4, 4);
	const v2y = rng.int(-4, 4);
	let l1 = rng.int(-3, 3);
	let l2 = rng.int(-3, 3);
	if (l1 === l2) l2 = l1 + 1;
	return { key: key(v1x, v1y, v2x, v2y, l1, l2), v1x, v1y, v2x, v2y, l1, l2 };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, choose, 100);
	const { v1x, v1y, v2x, v2y, l1, l2 } = cand;

	const correct = { v1x, v1y, v2x, v2y, l1, l2, text: optText(v1x, v1y, v2x, v2y, l1, l2) };

	const candidates = [
		{ v1x: v2x, v1y: v2y, v2x: v1x, v2y: v1y, l1, l2 }, // swapped eigenvectors
		{ v1x, v1y, v2x, v2y, l1: l2, l2: l1 }, // swapped eigenvalues
		{ v1x: -v1x, v1y: -v1y, v2x, v2y, l1, l2 }, // negated v1
		{ v1x, v1y, v2x: -v2x, v2y: -v2y, l1, l2 }, // negated v2
		{ v1x, v1y, v2x, v2y, l1: l1 + 1, l2 } // wrong eigenvalue
	];

	const seen = new Set([key(v1x, v1y, v2x, v2y, l1, l2)]);
	const distractors = [];
	for (const c of candidates) {
		const k = key(c.v1x, c.v1y, c.v2x, c.v2y, c.l1, c.l2);
		if (seen.has(k)) continue;
		seen.add(k);
		distractors.push({ ...c, text: optText(c.v1x, c.v1y, c.v2x, c.v2y, c.l1, c.l2) });
		if (distractors.length === 3) break;
	}

	const options = [correct, ...distractors];
	for (let i = options.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = options[i];
		options[i] = options[j];
		options[j] = tmp;
	}
	const correctIndex = options.findIndex(
		(o) => key(o.v1x, o.v1y, o.v2x, o.v2y, o.l1, o.l2) === key(v1x, v1y, v2x, v2y, l1, l2)
	);
	const rendered = options.map((o) => ({ text: o.text }));

	const seed = JSON.stringify({ options: rendered, correctIndex });

	const prompt =
		`A $2\\times 2$ matrix $A$ has eigenvalue/eigenvector pairs ` +
		`$(${l1}, \\begin{pmatrix} ${v1x} \\\\ ${v1y} \\end{pmatrix})$ and ` +
		`$(${l2}, \\begin{pmatrix} ${v2x} \\\\ ${v2y} \\end{pmatrix})$. ` +
		`Find $M$ and $D$ such that $A = M D M^{-1}$.`;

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
