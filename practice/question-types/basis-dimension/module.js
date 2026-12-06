// basis-dimension question type (multiple choice).
//
// Generates a 3x5 row-echelon matrix U with a random set of pivot columns, then
// asks for the dimension of span(S) and a basis (the original vectors at the
// pivot columns). The dimension equals the number of pivots and the basis is
// the set of pivot-column vectors. Options bundle a dimension with a basis set;
// distractors change the dimension and/or the column selection. The correct
// index is packed into the seed so `mark` is pure.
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

// Choose `r` pivot columns (1..5) satisfying c_i >= i (echelon structure).
function choosePivots(rng, r) {
	const cols = [];
	for (let i = 0; i < r; i++) {
		const min = i + 1;
		const max = 5 - (r - 1 - i);
		cols.push(rng.int(min, max));
	}
	return cols;
}

function choose(rng) {
	const r = rng.int(2, 3);
	const pivots = choosePivots(rng, r);
	return { key: `r${r}:${pivots.join(',')}`, r, pivots };
}

// Build a random echelon matrix string given pivot columns (1-indexed).
function buildMatrix(rng, pivots) {
	const rows = [];
	for (let i = 0; i < 3; i++) {
		const row = [];
		for (let c = 1; c <= 5; c++) {
			if (i < pivots.length && pivots[i] === c) {
				row.push('1');
			} else if (i < pivots.length && c > pivots[i]) {
				row.push(`${rng.int(-4, 4)}`);
			} else {
				row.push('0');
			}
		}
		rows.push(row.join(' & '));
	}
	return `\\begin{pmatrix} ${rows.join(' \\\\ ')} \\end{pmatrix}`;
}

function basisKey(cols) {
	return cols.join(',');
}

function basisText(cols) {
	return `\\{${cols.map((c) => `v_{${c}}`).join(', ')}\\}`;
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, choose, 100);
	const { r, pivots } = cand;
	const matrix = buildMatrix(rng, pivots);

	// Correct: dimension r, basis = pivot columns.
	const correct = { dim: r, cols: pivots, text: `dim $= ${r}$, basis $= ${basisText(pivots)}$` };

	// Distractor candidates: wrong dimension, or basis missing/adding a column.
	const nonPivot = [];
	for (let c = 1; c <= 5; c++) if (!pivots.includes(c)) nonPivot.push(c);

	const dists = [];
	// wrong dim (r+1 or r-1), same basis
	if (r + 1 <= 3) dists.push({ dim: r + 1, cols: pivots, text: `dim $= ${r + 1}$, basis $= ${basisText(pivots)}$` });
	if (r - 1 >= 1) dists.push({ dim: r - 1, cols: pivots, text: `dim $= ${r - 1}$, basis $= ${basisText(pivots)}$` });
	// same dim, basis swapped one pivot for a non-pivot
	if (nonPivot.length) {
		const swapped = pivots.slice(0, pivots.length - 1).concat(nonPivot[0]);
		dists.push({ dim: r, cols: swapped, text: `dim $= ${r}$, basis $= ${basisText(swapped)}$` });
	}
	// same dim, basis missing one pivot
	if (pivots.length > 1) {
		const missing = pivots.slice(0, pivots.length - 1);
		dists.push({ dim: r, cols: missing, text: `dim $= ${r}$, basis $= ${basisText(missing)}$` });
	}

	// Deduplicate and take 3.
	const seen = new Set([`${r}:${basisKey(pivots)}`]);
	const distractors = [];
	for (const d of dists) {
		const k = `${d.dim}:${basisKey(d.cols)}`;
		if (seen.has(k)) continue;
		seen.add(k);
		distractors.push(d);
		if (distractors.length === 3) break;
	}

	const options = [correct, ...distractors];
	for (let i = options.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = options[i];
		options[i] = options[j];
		options[j] = tmp;
	}
	const correctIndex = options.findIndex((o) => o.dim === r && basisKey(o.cols) === basisKey(pivots));
	const rendered = options.map((o) => ({ text: o.text }));

	const seed = JSON.stringify({ options: rendered, correctIndex });

	const prompt =
		`Let $S = \\{v_1, v_2, v_3, v_4, v_5\\}$ be a set of five vectors in $\\mathbb{R}^3$ and let ` +
		`$W = \\mathrm{span}(S)$. When these vectors are placed as columns into a matrix $A$ and ` +
		`$A$ is row-reduced to echelon form, we get $U = ${matrix}$. ` +
		`What are the dimension of $W$ and a basis for $W$?`;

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
