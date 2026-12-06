// zero-vector question type (multiple choice).
//
// Picks a standard vector space — R^n (n = 2..5), P_n(R) (n = 1..4),
// M_mn(R) (m,n = 1..3) or C^n (n = 1..3) — and asks for its zero vector. The
// correct zero vector is rendered in LaTeX from the space's kind/params; three
// distinct plausible distractors are built (wrong length, a non-zero vector, a
// matrix of the wrong shape, …). Options are shuffled deterministically and the
// correct index is packed into the seed, so `mark` is pure.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

function zeroVec(n) {
	const parts = [];
	for (let i = 0; i < n; i++) parts.push('0');
	return `\\left(${parts.join(',\\ ')}\\right)`;
}

function onesVec(n) {
	const parts = [];
	for (let i = 0; i < n; i++) parts.push('1');
	return `\\left(${parts.join(',\\ ')}\\right)`;
}

function unitVec(n) {
	const parts = [];
	for (let i = 0; i < n; i++) parts.push(i === 0 ? '1' : '0');
	return `\\left(${parts.join(',\\ ')}\\right)`;
}

function lastScaledVec(n, k) {
	const parts = [];
	for (let i = 0; i < n; i++) parts.push(i === n - 1 ? String(k) : '0');
	return `\\left(${parts.join(',\\ ')}\\right)`;
}

function matrix(rows, cols, fill) {
	const rowStrings = [];
	for (let r = 0; r < rows; r++) {
		const cells = [];
		for (let c = 0; c < cols; c++) cells.push(fill(r, c));
		rowStrings.push(cells.join(' & '));
	}
	return `\\begin{pmatrix} ${rowStrings.join(' \\\\ ')} \\end{pmatrix}`;
}

function zeroMatrix(rows, cols) {
	return matrix(rows, cols, () => '0');
}

function onesMatrix(rows, cols) {
	return matrix(rows, cols, () => '1');
}

function dedupe(items) {
	const out = [];
	const seen = {};
	for (const item of items) {
		if (seen[item]) continue;
		seen[item] = true;
		out.push(item);
	}
	return out;
}

// Enumerate every concrete (kind, params) this type can pose, so the dedup key
// is a stable identity independent of the distractor-shaping rng draws.
function allParams() {
	const out = [];
	for (let n = 2; n <= 5; n++) out.push({ kind: 'Rn', n });
	for (let n = 1; n <= 4; n++) out.push({ kind: 'Pn', n });
	for (let m = 1; m <= 3; m++) for (let n = 1; n <= 3; n++) out.push({ kind: 'Mmn', m, n });
	for (let n = 1; n <= 3; n++) out.push({ kind: 'Cn', n });
	return out;
}

// Choose an entry from `pool` whose key has not been used yet this run.
// Keys already used are in state.used; exhausted pools fall back to the full
// pool so a draw never fails.
function pickUnseen(rng, pool, state, keyOf) {
	const used = Array.isArray(state.used) ? state.used : [];
	const usedSet = {};
	for (const k of used) usedSet[k] = true;
	const fresh = pool.filter((e) => !usedSet[keyOf(e)]);
	const from = fresh.length > 0 ? fresh : pool;
	const entry = from[rng.int(0, from.length - 1)];
	used.push(keyOf(entry));
	state.used = used;
	return entry;
}

function buildQuestion(rng, params) {
	const kind = params.kind;

	if (kind === 'Rn') {
		const n = params.n;
		const correct = zeroVec(n);
		const distractors = dedupe([
			zeroVec(n + 1),
			zeroVec(n - 1),
			onesVec(n),
			unitVec(n)
		]).filter((s) => s !== correct);
		return {
			space: `\\mathbb{R}^{${n}}`,
			correct,
			distractors,
			seedParams: { kind, n }
		};
	}

	if (kind === 'Pn') {
		const n = params.n;
		const correct = '0';
		const distractors = dedupe([`x^{${n}}`, '1', `x`, zeroVec(2)]).filter(
			(s) => s !== correct
		);
		return {
			space: `P_${n}(\\mathbb{R})`,
			correct,
			distractors,
			seedParams: params
		};
	}

	if (kind === 'Mmn') {
		const m = params.m;
		const n = params.n;
		const correct = zeroMatrix(m, n);
		const distractors = dedupe([
			onesMatrix(m, n),
			zeroMatrix(m + 1, n),
			zeroMatrix(m, n + 1),
			matrix(m, n, (r, c) => (r === 0 && c === 0 ? '1' : '0')),
			zeroMatrix(m + 2, n)
		]).filter((s) => s !== correct);
		return {
			space: `M_{${m}${n}}(\\mathbb{R})`,
			correct,
			distractors,
			seedParams: params
		};
	}

	// Cn
	const n = params.n;
	const correct = zeroVec(n);
	const distractors = dedupe([zeroVec(n + 1), onesVec(n), unitVec(n), lastScaledVec(n, 3)]).filter(
		(s) => s !== correct
	);
	return {
		space: `\\mathbb{C}^{${n}}`,
		correct,
		distractors,
		seedParams: params
	};
}

export function generate(rng, state) {
	state = state || {};
	const params = pickUnseen(rng, allParams(), state, (e) => e.kind + '|' + JSON.stringify(e));
	const q = buildQuestion(rng, params);
	const texts = [`$${q.correct}$`, ...q.distractors.slice(0, 3).map((d) => `$${d}$`)];

	// Deterministic Fisher-Yates shuffle.
	for (let i = texts.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = texts[i];
		texts[i] = texts[j];
		texts[j] = tmp;
	}

	const options = texts.map((text) => ({ text }));
	const correctText = `$${q.correct}$`;
	const correctIndex = texts.indexOf(correctText);
	const seed = JSON.stringify({
		options,
		correctIndex,
		params: q.seedParams,
		space: q.space
	});

	const prompt = `What is the zero vector of $${q.space}$?`;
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
