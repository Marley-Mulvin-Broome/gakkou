// rank-nullity question type (multiple choice).
//
// Generates a 3x4 (or 3x5) row-echelon matrix U with a random number of pivots
// and asks for rank(A) and nullity(A). rank = number of pivots and
// nullity = (#columns) - rank. Options bundle (rank, nullity) pairs; distractors
// swap the two or shift both. The correct index is packed into the seed so
// `mark` is pure.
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

function choosePivots(rng, r, n) {
	const cols = [];
	for (let i = 0; i < r; i++) {
		const min = i + 1;
		const max = n - (r - 1 - i);
		cols.push(rng.int(min, max));
	}
	return cols;
}

function choose(rng) {
	const n = rng.int(4, 5);
	const r = rng.int(1, 3);
	const pivots = choosePivots(rng, r, n);
	return { key: `n${n}:${pivots.join(',')}`, n, r, pivots };
}

function buildMatrix(rng, rows, cols, pivots) {
	const out = [];
	for (let i = 0; i < rows; i++) {
		const row = [];
		for (let c = 1; c <= cols; c++) {
			if (i < pivots.length && pivots[i] === c) row.push('1');
			else if (i < pivots.length && c > pivots[i]) row.push(`${rng.int(-4, 4)}`);
			else row.push('0');
		}
		out.push(row.join(' & '));
	}
	return `\\begin{pmatrix} ${out.join(' \\\\ ')} \\end{pmatrix}`;
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, choose, 100);
	const { n, r, pivots } = cand;
	const matrix = buildMatrix(rng, 3, n, pivots);

	const rank = r;
	const nullity = n - r;
	const correct = { rank, nullity, text: `rank $= ${rank}$, nullity $= ${nullity}$` };

	const candidates = [
		{ rank: nullity, nullity: rank }, // swapped
		{ rank: rank + 1, nullity: nullity - 1 },
		{ rank: rank - 1, nullity: nullity + 1 },
		{ rank: rank, nullity: nullity + 1 },
		{ rank: rank + 1, nullity: nullity }
	].filter((d) => d.rank >= 0 && d.nullity >= 0);

	const seen = new Set([`${rank}|${nullity}`]);
	const distractors = [];
	for (const d of candidates) {
		const k = `${d.rank}|${d.nullity}`;
		if (seen.has(k)) continue;
		seen.add(k);
		distractors.push({ ...d, text: `rank $= ${d.rank}$, nullity $= ${d.nullity}$` });
		if (distractors.length === 3) break;
	}

	const options = [correct, ...distractors];
	for (let i = options.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = options[i];
		options[i] = options[j];
		options[j] = tmp;
	}
	const correctIndex = options.findIndex((o) => o.rank === rank && o.nullity === nullity);
	const rendered = options.map((o) => ({ text: o.text }));

	const seed = JSON.stringify({ options: rendered, correctIndex });

	const prompt =
		`The matrix $A$ has row-reduced echelon form $U = ${matrix}$. ` +
		`State the rank and nullity of $A$.`;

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
