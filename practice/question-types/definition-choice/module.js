// definition-choice question type (multiple choice).
//
// Two fixed factual questions, chosen at random: the correct definition of
// span(S), or the correct definition of linear independence. Each question has a
// fixed set of four options (one correct + three distractors taken from the
// canonical mistake variants). Because the questions are fixed, the options are
// hard-coded LaTeX strings in a catalog and shuffled deterministically; the
// correct index is packed into the seed so `mark` is pure.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

const CATALOG = [
	{
		key: 'span',
		prompt: 'Which of the following is the correct definition of $\\operatorname{span}(S)$?',
		correct:
			'$\\operatorname{span}(S)$ is the set of all linear combinations of vectors in $S$.',
		distractors: [
			'$\\operatorname{span}(S)$ is the set of all linear combinations with $\\lambda = 0$.',
			'$\\operatorname{span}(S)$ is the set of all linear combinations where each $\\lambda_i \\in V$.',
			'$\\operatorname{span}(S)$ is the set of all linear combinations with unique scalars.'
		]
	},
	{
		key: 'independence',
		prompt:
			'Which of the following is the correct definition of linear independence for a set $\\{v_1, \\dots, v_n\\}$?',
		correct:
			'The only scalars with $\\lambda_1 v_1 + \\cdots + \\lambda_n v_n = 0$ are $\\lambda_1 = \\cdots = \\lambda_n = 0$.',
		distractors: [
			'There exist scalars, not all zero, with $\\lambda_1 v_1 + \\cdots + \\lambda_n v_n = 0$.',
			'Every $v_i$ is a scalar multiple of $v_{i+1}$.',
			'The vectors are pairwise distinct.'
		]
	}
];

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

function chooseEntry(rng) {
	const idx = rng.int(0, CATALOG.length - 1);
	const e = CATALOG[idx];
	return { key: e.key, idx };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, chooseEntry, 100);
	const entry = CATALOG[cand.idx];

	const options = [entry.correct, ...entry.distractors];

	// Deterministic Fisher-Yates shuffle.
	for (let i = options.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = options[i];
		options[i] = options[j];
		options[j] = tmp;
	}

	const correctIndex = options.indexOf(entry.correct);
	const rendered = options.map((o) => ({ text: o }));
	const seed = JSON.stringify({ options: rendered, correctIndex });

	return { prompt: entry.prompt, seed, options: rendered };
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
