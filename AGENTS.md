# Agent Instructions

## LaTeX formatting (critical — check before every response)

Always follow `.opencode/skills/latex-formatting/SKILL.md` when writing math. The user's client
breaks on many LaTeX commands, so **verify every math expression renders correctly before
returning a response**.

Rules:
- Inline math: `\(...\)` on a **single line** (no line breaks inside).
- Display math: `$$` on its own line, content on its own line, closing `$$` on its own line.
- **Only KaTeX-safe commands.** Never use `\text{}`, `\textbf{}`, `\mathbf{}`, `\boldsymbol{}`,
  `\dfrac`, `\boxed{}`, `\underbrace{}`, `\color{}`, or spacing commands like `\,`, `\;`, `\!`,
  `\quad`, `\big`.
- Use `\frac` (not `\dfrac`), `\mathrm{}` for multi-letter upright names (not `\text{}`).
- Prefer plain notation: write vectors as \((-6, -4)\) with a normal space, not \((-6,\,-4)\).
- Subscripts \(e_1, e_2\) and basic operators are fine.

**Before responding:** re-read the math in the draft; if any command isn't in the safe list,
replace it with plain text or a safe equivalent.
