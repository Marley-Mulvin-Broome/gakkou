// polynomial-independence question type (multiple choice).
//
// Presents a 3×4 row-echelon matrix U (rows = three polynomials p1, p2, p3 in
// P_3, columns = their four coefficients) and asks whether p1, p2, p3 are
// linearly independent. The matrix is generated in one of two shapes:
//   independent: three pivot rows (no zero row) -> rank 3
//   dependent:   a zero bottom row -> rank < 3
// The correct "Yes/No + reason" is derived from whether the bottom row is all
// zeros. Options are shuffled deterministically; the correct index is packed
// into the seed so `mark` is pure. The matrix is rendered with
// \begin{matrix}...\end{matrix}.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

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

// One candidate: a 3x4 echelon matrix in one of the two shapes.
function chooseMatrix(rng) {
	const independent = rng.random() < 0.5;
	const a = rng.int(0, 4);
	const b = rng.int(0, 4);
	const c = rng.int(0, 4);
	const d = rng.int(0, 4);
	const e = rng.int(0, 4);
	const f = rng.int(0, 4);

	const rows = [
		[1, a, b, c],
		[0, 1, d, e],
		independent ? [0, 0, 1, f] : [0, 0, 0, 0]
	];
	const key = JSON.stringify(rows);
	return { key, rows, independent };
}

function renderMatrix(rows) {
	const lines = rows.map((row) => row.join(' & '));
	return `\\begin{matrix} ${lines.join(' \\\\ ')} \\end{matrix}`;
}

const OPTIONS = [
	{ key: 'yes', text: 'Yes — three pivots, so they are independent' },
	{ key: 'noZero', text: 'No — there is a zero row, so they are dependent' },
	{ key: 'noRank', text: 'No — the rank is less than 3' },
	{ key: 'yesFree', text: 'Yes — there are no free variables' }
];

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, chooseMatrix, 100);
	const independent = cand.independent;
	const rows = cand.rows;

	const correctKey = independent ? 'yes' : 'noZero';

	const order = OPTIONS.slice();
	for (let i = order.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = order[i];
		order[i] = order[j];
		order[j] = tmp;
	}

	const options = order.map((o) => ({ text: o.text }));
	const correctIndex = order.findIndex((o) => o.key === correctKey);
	const seed = JSON.stringify({ options, correctIndex, rows });

	const matrixLatex = renderMatrix(rows);
	const prompt =
		`The polynomials $p_1, p_2, p_3 \\in P_3(\\mathbb{R})$ reduce to the echelon form ` +
		`$$${matrixLatex}$$ Are $p_1, p_2, p_3$ linearly independent?`;

	return { prompt, seed, options };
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
