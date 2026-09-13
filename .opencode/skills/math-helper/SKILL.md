---
name: math-helper
description: Simplify, differentiate, integrate, compute limits, solve recurrences, plot growth curves, and compare asymptotic growth rates. Use when the educational loop needs to verify mathematical identities, check limit calculations, plot growth functions, or solve recurrences.
---

# Math Helper

A CLI toolbox for symbolic and numeric math, driven by `scripts/math_helper.py`. Requires Python 3.9+ with `sympy`, `numpy`, and `matplotlib` — all three are installed.

## Commands

All commands follow the pattern `python scripts/math_helper.py <command> [options]`.

### simplify

Symbolically simplify an expression.

```bash
python scripts/math_helper.py simplify "x**2 + 2*x + 1 - (x+1)**2"   # -> 0
python scripts/math_helper.py simplify "sin(x)**2 + cos(x)**2"        # -> 1
```

### derivative

Differentiate an expression with respect to a variable.

```bash
python scripts/math_helper.py derivative "x**3 + 2*x**2" --var x       # -> 3*x**2 + 4*x
python scripts/math_helper.py derivative "exp(x)*sin(x)" --var x       # -> exp(x)*sin(x) + exp(x)*cos(x)
```

### integral

Compute definite or indefinite integrals.

```bash
python scripts/math_helper.py integral "x**2" --var x                  # indefinite -> x**3/3
python scripts/math_helper.py integral "x**2" --var x --from 0 --to 1  # definite -> 1/3
python scripts/math_helper.py integral "1/x" --var x                   # -> log(x)
```

### limit

Compute limits, including one-sided limits and limits at infinity.

```bash
python scripts/math_helper.py limit "sin(x)/x" --var x --point 0       # -> 1
python scripts/math_helper.py limit "1/x" --var x --point 0 --dir "+"   # -> oo
python scripts/math_helper.py limit "exp(-x)" --var x --point oo        # -> 0
```

### solve-recurrence

Solve a recurrence relation for its closed form.

```bash
python scripts/math_helper.py solve-recurrence "T(n)=2*T(n/2)+n" --initial "T(1)=1"
python scripts/math_helper.py solve-recurrence "a(n)=a(n-1)+a(n-2)" --initial "a(0)=0,a(1)=1"
```

### plot-growth

Plot one or more functions over a range and save to a file. Useful for visualizing asymptotic trends.

```bash
python scripts/math_helper.py plot-growth "n, n*log(n), n**2" --from 1 --to 100 --output growth.png
python scripts/math_helper.py plot-growth "log(n), sqrt(n)" --from 1 --to 1000 --title "Sublinear Growth"
```

### compare-growth

Compare asymptotic growth rates of two functions. Returns which grows faster, or whether they are asymptotically equivalent.

```bash
python scripts/math_helper.py compare-growth "n**2" "n**3"            # -> n**3 grows faster
python scripts/math_helper.py compare-growth "n*log(n)" "n**2"        # -> n**2 grows faster
python scripts/math_helper.py compare-growth "2*n**2 + n" "n**2"      # -> asymptotically equivalent (both Theta(n**2))
```

### expand

Expand a factored expression.

```bash
python scripts/math_helper.py expand "(x+1)*(x+2)"                    # -> x**2 + 3*x + 2
python scripts/math_helper.py expand "(a+b)**3"                       # -> a**3 + 3*a**2*b + 3*a*b**2 + b**3
```

### factor

Factor a polynomial over the rationals.

```bash
python scripts/math_helper.py factor "x**2 - 1"                       # -> (x-1)*(x+1)
python scripts/math_helper.py factor "x**3 - 6*x**2 + 11*x - 6"      # -> (x-1)*(x-2)*(x-3)
```

## When to use

| Educational need | Command |
|-----------------|---------|
| Verify an algebraic identity or check the user's simplification | `simplify` |
| Check a derivative calculation | `derivative` |
| Check an integral or compute area under a curve | `integral` |
| Verify a limit (including L'Hopital cases) | `limit` |
| Solve a recurrence to explain closed-form complexity | `solve-recurrence` |
| Visualize how functions grow (e.g., teaching Big-O) | `plot-growth` |
| Settle which function dominates asymptotically | `compare-growth` |
| Expand a factored form for verification | `expand` |
| Factor a polynomial to find roots | `factor` |

All commands output results directly to stdout. The `plot-growth` command additionally writes a `.png` file.
