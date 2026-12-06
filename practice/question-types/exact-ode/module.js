// exact-ode question type (multiple choice).
//
// Presents four ODEs of the form M dx + N dy = 0 and asks which is exact. An
// ODE is exact iff M_y = N_x. The exact option is built from a potential
// F = x^p y^q (so M = p x^(p-1) y^q, N = q x^p y^(q-1)); the three distractors
// perturb exponents so M_y != N_x. Options are shuffled deterministically; the
// correct index is packed into the seed so `mark` is pure.
//
// Runs in the gakkou sandbox: no Node globals, only the allowlist plus the
// injected `rng`. The only exported surface is `generate` and `mark`.

// Build a (p, q) that makes M dx + N dy exact when M = p x^(p-1) y^q,
// N = q x^p y^(q-1). Each distractor tweaks one exponent.
function odeKey(p, q, dm, dn) {
	return `${p}|${q}|${dm}|${dn}`;
}

function fmtOde(p, q, dm, dn) {
	// dm, dn shift the exponents of M and N relative to the exact form.
	const Mp = p - 1 + dm;
	const Mq = q + dn;
	const Np = p + dm;
	const Nq = q - 1 + dn;
	const mCoef = p;
	const nCoef = q;
	const mTerm = `${mCoef} x^{${Mp}} y^{${Mq}}`;
	const nTerm = `${nCoef} x^{${Np}} y^{${Nq}}`;
	return `(${mTerm})\\,dx + (${nTerm})\\,dy = 0`;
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
	const p = rng.int(2, 4);
	const q = rng.int(2, 4);
	return { key: `${p},${q}`, p, q };
}

export function generate(rng, state) {
	const cand = pickUnseen(rng, state, choose, 100);
	const { p, q } = cand;

	// Exact: dm = 0, dn = 0.
	const exact = { p, q, dm: 0, dn: 0, text: fmtOde(p, q, 0, 0) };

	// Distractors perturb exponents so M_y != N_x.
	const dists = [
		{ p, q, dm: 0, dn: 1 }, // q bumped in M
		{ p, q, dm: 1, dn: 0 }, // p bumped in M
		{ p, q, dm: 0, dn: -1 } // q dropped in M
	].map((d) => ({ ...d, text: fmtOde(p, q, d.dm, d.dn) }));

	const options = [exact, ...dists];
	for (let i = options.length - 1; i > 0; i--) {
		const j = rng.int(0, i);
		const tmp = options[i];
		options[i] = options[j];
		options[j] = tmp;
	}
	const correctIndex = options.findIndex((o) => o.dm === 0 && o.dn === 0);
	const rendered = options.map((o) => ({ text: `$${o.text}$` }));

	const seed = JSON.stringify({ options: rendered, correctIndex });

	const prompt =
		`Which of the following differential equations $M\\,dx + N\\,dy = 0$ is exact? ` +
		`(Recall: an ODE is exact when $\\partial M/\\partial y = \\partial N/\\partial x$.)`;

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
