// reduction-direction question type (multiple choice).
//
// Presents a reduction formula and a task "given I_k, find I_j" with k ≠ j, and
// asks whether you step UP or DOWN and by how many steps. The standard
// recurrences relate I_n to I_{n-1}, so:
//   target > given  -> step UP   (each step raises the index by 1)
//   target < given  -> step DOWN (each step lowers the index by 1)
// The number of steps is |target - given|. The correct option is derived from
// the given/target indices, and distractors cover the other direction and/or a
// step-count off by one. Options are shuffled deterministically; the correct
// index is packed into the seed so `mark` is pure.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

// Standard recurrences relating I_n to I_{n-1}. Each has a LaTeX description
// and an explicit direction reference so the prompt can name the lower index.
const RECURRENCES = [
	{
		desc: (n) => `I_{${n}} = e - ${n}\\, I_{${n - 1}}`,
		relates: (n) => `I_{${n}}` + ' and ' + `I_{${n - 1}}`
	},
	{
		desc: (n) => `I_{${n}} = \\frac{${2 * n}}{${2 * n + 1}}\\, I_{${n - 1}}`,
		relates: (n) => `I_{${n}}` + ' and ' + `I_{${n - 1}}`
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

function chooseTask(rng) {
	const recIdx = rng.int(0, RECURRENCES.length - 1);
	const given = rng.int(2, 9);
	let target = rng.int(0, 10);
	while (target === given) {
		target = rng.int(0, 10);
	}
	return { key: `${recIdx},${given},${target}`, recIdx, given, target };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, chooseTask, 100);
	const recIdx = cand.recIdx;
	const given = cand.given;
	const target = cand.target;
	const rec = RECURRENCES[recIdx];

	const steps = Math.abs(target - given);
	const direction = target > given ? 'up' : 'down';

	const correctText = `Step ${direction} by ${steps} step${steps === 1 ? '' : 's'}`;

	// Distractors: wrong direction and/or step-count off by one.
	const otherDir = direction === 'up' ? 'down' : 'up';
	const distractors = [
		`Step ${otherDir} by ${steps} step${steps === 1 ? '' : 's'}`,
		`Step ${direction} by ${steps + 1} step${steps + 1 === 1 ? '' : 's'}`,
		`Step ${otherDir} by ${steps + 1} step${steps + 1 === 1 ? '' : 's'}`
	];

	const options = [correctText, ...distractors];

	// Deterministic Fisher-Yates shuffle.
	for (let i = options.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = options[i];
		options[i] = options[j];
		options[j] = tmp;
	}

	const correctIndex = options.indexOf(correctText);
	const rendered = options.map((o) => ({ text: o }));
	const seed = JSON.stringify({ options: rendered, correctIndex, recIdx, given, target });

	const recDesc = RECURRENCES[recIdx].desc(given + 1);
	const prompt =
		`Given the reduction formula $${recDesc}$, suppose you know $I_{${given}}$ ` +
		`and want to find $I_{${target}}$. ` +
		`Do you step up or down, and how many steps?`;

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
