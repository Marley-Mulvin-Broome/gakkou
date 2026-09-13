---
name: latex-formatting
description: Strict LaTeX formatting rules for math output. Use whenever rendering mathematical expressions, equations, or notation in any output. Enforces KaTeX-compatible delimiters, line placement, and command restrictions.
---

# LaTeX Formatting Rules

When outputting mathematical expressions, follow these strict formatting rules:

## 1. Inline Math

Use `\(...\)` wrapped around your expression on a SINGLE LINE.

Good:
`\(E = mc^2\)`

Bad:
`$E = mc^2$`
`\(\nE = mc^2\n\)` (no line breaks inside)

## 2. Display Math

Use `$$` on its own line, content on its own line, closing `$$` on its own line.

Good:
$$
\sum_{i=1}^{n} i = \frac{n(n+1)}{2}
$$

Bad:
`$$\sum_{i=1}^{n} i = \frac{n(n+1)}{2}$$`

## 3. KaTeX-Compatible Commands Only

Do NOT use: `\begin{align}`, `\text{}`, `\textbf{}`, `\label`, `\ref`, or other LaTeX environments and packages.

Use basic KaTeX-supported constructs only:
- **Fractions:** `\frac{a}{b}`
- **Greek:** `\alpha`, `\beta`, `\pi`, `\theta`, `\sigma`
- **Operators:** `\sum`, `\int`, `\prod`, `\lim`
- **Brackets:** `\left(`, `\right)`, `\lbrace`, `\rbrace`
- **Accents:** `\hat{x}`, `\bar{x}`, `\tilde{x}`
- **Matrices:** `\begin{matrix}...\end{matrix}` (basic KaTeX matrices work)
- **Limits:** `\lim_{x \to a}`, `\lim_{x \to a^+}`, `\lim_{x \to \infty}`
- **Symbols:** `\infty`, `\to`, `\cup`, `\cap`, `\subseteq`, `\emptyset`, `\circ`, `\cdot`

## 4. Variables and Functions

- Multi-letter variable names: use `\text{abc}` — but NOT `\text{}` (it's restricted)
  - WORKAROUND: use upright letters with `\mathrm{}` instead: `\mathrm{Domain}`
  - Or just keep it as plain text outside math delimiters when possible
- Function names: use `\sin`, `\cos`, `\tan`, `\ln`, `\log`, `\lim`, `\max`, `\min`
