// LaTeX → mathjs normalization for free-text math answers.
//
// Students frequently type answers using LaTeX (KaTeX-style) notation rather
// than the plain mathjs syntax the question-type `mark` functions compare
// against. This module converts the common subset of LaTeX a student is likely
// to type into mathjs-parseable syntax.
//
// It is deliberately PURE and dependency-free (no mathjs, no Node, no browser
// APIs) so the exact same source can be serialised into the sandbox worker and
// evaluated there (see workerPool.ts), exposing it to question modules as the
// global `normalizeLatex`. Keeping it self-contained means `.toString()` is a
// complete, portable definition.
//
// Design: a small recursive scanner (`expand`) walks the input once. Macros that
// take brace arguments (`\frac`, `\sqrt`) consume and recursively expand their
// arguments, so nesting works (`\frac{\frac{a}{b}}{c}`). Any remaining braces
// are treated as grouping and become parentheses (`x^{3}` → `x^(3)`). The
// function never throws: malformed input yields a best-effort string.

/**
 * Convert common LaTeX math notation to mathjs-parseable syntax.
 *
 * Handles math delimiters, spacing macros, `\frac`/`\sqrt` (including nested and
 * optional-index forms), grouping braces, Greek letters, named functions,
 * operators (`\cdot`, `\times`, `\div`) and `\infty`. Best-effort and total:
 * never throws, and is harmless when called on input that is already mathjs.
 *
 * The function is intentionally SELF-CONTAINED (all lookup tables live in its
 * body, no references to module scope) so its `.toString()` is a complete
 * portable definition that the sandbox serialises into the worker verbatim.
 */
export function normalizeLatex(input: string): string {
	const MACROS: Record<string, string> = {
		cdot: '*',
		times: '*',
		div: '/',
		pi: 'pi',
		theta: 'theta',
		alpha: 'alpha',
		beta: 'beta',
		lambda: 'lambda',
		phi: 'phi',
		mu: 'mu',
		sigma: 'sigma',
		infty: 'Infinity',
		sin: 'sin',
		cos: 'cos',
		tan: 'tan',
		sec: 'sec',
		csc: 'csc',
		cot: 'cot',
		log: 'log',
		ln: 'ln',
		exp: 'exp',
		sinh: 'sinh',
		cosh: 'cosh',
		tanh: 'tanh',
		arcsin: 'arcsin',
		arccos: 'arccos',
		arctan: 'arctan'
	};

	if (typeof input !== 'string') return '';

	let s = input.trim();

	// 1. Strip math delimiters, outermost first, repeatedly (e.g. `$$\pi$$`).
	let stripped = true;
	while (stripped) {
		stripped = false;
		if (s.length >= 4 && s.startsWith('$$') && s.endsWith('$$')) {
			s = s.slice(2, -2).trim();
			stripped = true;
		} else if (s.length >= 2 && s.startsWith('$') && s.endsWith('$')) {
			s = s.slice(1, -1).trim();
			stripped = true;
		} else if (s.length >= 4 && s.startsWith('\\(') && s.endsWith('\\)')) {
			s = s.slice(2, -2).trim();
			stripped = true;
		} else if (s.length >= 4 && s.startsWith('\\[') && s.endsWith('\\]')) {
			s = s.slice(2, -2).trim();
			stripped = true;
		}
	}

	// 2. Strip spacing/formatting macros that carry no math meaning.
	s = s.replace(/\\qquad/g, ' ');
	s = s.replace(/\\quad/g, ' ');
	s = s.replace(/\\[,;:!]/g, '');
	s = s.replace(/\\left(?![a-zA-Z])/g, '');
	s = s.replace(/\\right(?![a-zA-Z])/g, '');
	s = s.replace(/~/g, ' ');

	// Read a balanced `{...}` group starting at `start` (which must be `{`).
	const readGroup = (src: string, start: number): { content: string; end: number } | null => {
		if (src[start] !== '{') return null;
		let depth = 0;
		for (let i = start; i < src.length; i++) {
			const ch = src[i];
			if (ch === '{') depth++;
			else if (ch === '}') {
				depth--;
				if (depth === 0) return { content: src.slice(start + 1, i), end: i + 1 };
			}
		}
		return null;
	};

	// Read a balanced `[...]` group (used by `\sqrt[n]{...}`).
	const readBracket = (src: string, start: number): { content: string; end: number } | null => {
		if (src[start] !== '[') return null;
		let depth = 0;
		for (let i = start; i < src.length; i++) {
			const ch = src[i];
			if (ch === '[') depth++;
			else if (ch === ']') {
				depth--;
				if (depth === 0) return { content: src.slice(start + 1, i), end: i + 1 };
			}
		}
		return null;
	};

	const expand = (src: string): string => {
		let out = '';
		let i = 0;
		while (i < src.length) {
			const ch = src[i];

			if (ch === '\\') {
				const match = /^\\([a-zA-Z]+)/.exec(src.slice(i));
				if (!match) {
					// Lone backslash (e.g. `\{`, `\\`): drop it; the next character
					// is handled on the next iteration.
					i += 1;
					continue;
				}
				const raw = match[1];
				const name = raw.toLowerCase();
				const after = i + 1 + raw.length;

				if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
					const numer = readGroup(src, after);
					const denom = numer ? readGroup(src, numer.end) : null;
					if (!numer || !denom) {
						out += raw;
						i = after;
						continue;
					}
					out += `((${expand(numer.content)})/(${expand(denom.content)}))`;
					i = denom.end;
					continue;
				}

				if (name === 'sqrt') {
					const index = readBracket(src, after);
					const arg = readGroup(src, index ? index.end : after);
					if (!arg) {
						out += raw;
						i = after;
						continue;
					}
					const inner = expand(arg.content);
					if (index) out += `((${inner})^(1/(${expand(index.content)})))`;
					else out += `sqrt(${inner})`;
					i = arg.end;
					continue;
				}

				const mapped = MACROS[name];
				if (mapped !== undefined) {
					out += mapped;
					i = after;
					continue;
				}

				// Unknown macro: best-effort drop of the leading backslash.
				out += raw;
				i = after;
				continue;
			}

			if (ch === '{') {
				const group = readGroup(src, i);
				if (group) {
					out += `(${expand(group.content)})`;
					i = group.end;
					continue;
				}
				i += 1; // unbalanced brace: drop
				continue;
			}

			if (ch === '}') {
				i += 1; // stray closing brace: drop
				continue;
			}

			out += ch;
			i += 1;
		}
		return out;
	};

	return expand(s);
}
