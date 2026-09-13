#!/usr/bin/env python3
"""math_helper.py -- CLI tool for symbolic math, limits, recurrences, and growth plots.

Uses sympy, numpy, and matplotlib to support the educational loop's mathematical
needs: simplify, differentiate, integrate, compute limits, solve recurrences,
compare asymptotic growth, and plot function growth rates.
"""

import argparse
import re
import sys

import numpy as np
import sympy as sp
from matplotlib import pyplot as plt

DEFAULT_SYMBOLS = "n x y k T"


def _make_symbols(extra=""):
    """Return a dict of common symbols, optionally extended."""
    syms = {s: sp.Symbol(s) for s in DEFAULT_SYMBOLS.split()}
    for s in extra.split():
        if s and s not in syms:
            syms[s] = sp.Symbol(s)
    return syms


def _parse_expr(text, syms=None):
    """Convert a user expression string to a sympy expression.

    * Replaces ``^`` with ``**`` (power).
    * Uses the supplied symbol dict (or a default one).
    """
    if syms is None:
        syms = _make_symbols()
    cleaned = text.replace("^", "**")
    try:
        expr = sp.sympify(cleaned, locals=syms)
        return expr, syms
    except sp.SympifyError as exc:
        print(f"Error: Could not parse expression: {text}", file=sys.stderr)
        print(f"  {exc}", file=sys.stderr)
        sys.exit(1)


# ---------------------------------------------------------------------------
# Subcommand handlers
# ---------------------------------------------------------------------------

def cmd_simplify(args):
    expr, _ = _parse_expr(args.expression)
    result = sp.simplify(expr)
    result = sp.logcombine(result, force=True)
    result = sp.expand_log(result, force=True)
    print(sp.pretty(result, use_unicode=False))


def cmd_derivative(args):
    expr, syms = _parse_expr(args.expression)
    var = syms.get(args.var, sp.Symbol(args.var))
    result = sp.diff(expr, var)
    print(sp.pretty(result, use_unicode=False))


def cmd_integral(args):
    expr, syms = _parse_expr(args.expression)
    var = syms.get(args.var, sp.Symbol(args.var))
    if args.definite is not None:
        a, b = args.definite
        a_expr = sp.sympify(a, locals=syms)
        b_expr = sp.sympify(b, locals=syms)
        result = sp.integrate(expr, (var, a_expr, b_expr))
    else:
        result = sp.integrate(expr, var)
    # Pretty-print; sympy's own pretty printer handles most cases well
    print(sp.pretty(result, use_unicode=False))


def cmd_limit(args):
    expr, syms = _parse_expr(args.expression)
    var = syms.get(args.var, sp.Symbol(args.var))
    # Replace textual "oo" / "-oo" with sympy infinity symbols
    point_str = args.point
    if point_str in ("oo", "+oo", "inf", "+inf"):
        point = sp.oo
    elif point_str in ("-oo", "-inf"):
        point = -sp.oo
    else:
        point = sp.sympify(point_str, locals=syms)
    result = sp.limit(expr, var, point)
    print(sp.pretty(result, use_unicode=False))


def _parse_initial_condition(text, syms):
    """Parse a string like ``T(1)=1`` into ``((func, arg), value)``."""
    m = re.match(r"([A-Za-z]+)\(([^)]+)\)\s*=\s*(.+)", text.strip())
    if not m:
        print(f"Error: Cannot parse initial condition: {text}", file=sys.stderr)
        sys.exit(1)
    fname, arg_str, val_str = m.groups()
    func = syms.get(fname, sp.Symbol(fname))
    arg = sp.sympify(arg_str, locals=syms)
    value = sp.sympify(val_str, locals=syms)
    return func, arg, value


def _master_theorem_solve(recurrence_text, syms):
    """Attempt to solve T(n) = a*T(n/b) + f(n) via the master theorem.

    Returns a sympy expression string or None if it cannot match.
    """
    n = syms["n"]
    # Clean the recurrence text
    text = recurrence_text.replace("^", "**").replace(" ", "")

    # Match: T(n)=a*T(n/b)+f(n)  (allow T(n) = ... or just a*T(n/b) + ...)
    pattern = re.compile(
        r"T\(n\)\s*=\s*([\d.]+)\s*\*?\s*T\(n\s*/\s*([\d.]+)\)\s*\+\s*(.+)"
    )
    m = pattern.match(text)
    if not m:
        return None

    a = sp.Rational(m.group(1))
    b = sp.Rational(m.group(2))
    f_str = m.group(3)

    f_expr, _ = _parse_expr(f_str, syms)

    # Compute log_b(a)
    logb_a = sp.log(a, b)

    # Determine which case of the master theorem applies:
    # Compare f(n) with n^{log_b(a)}
    # We compute the limit of f(n) / n^{log_b(a)} as n -> oo

    # epsilon test: try to determine if f(n) grows polynomially smaller/larger
    # For simplicity, compare the limit of f(n) / n^c for some c

    # Case 1: f(n) = O(n^{log_b(a) - eps})   (polynomially smaller)
    # Case 2: f(n) = Theta(n^{log_b(a)} * log^k n)
    # Case 3: f(n) = Omega(n^{log_b(a) + eps}) + regularity condition

    # Heuristic: compute limit f(n)/n^{log_b(a)}
    nlogba = n ** logb_a
    try:
        ratio = sp.limit(f_expr / nlogba, n, sp.oo)
    except Exception:
        ratio = sp.nsimplify(f_expr / nlogba)

    if ratio == 0:
        # Case 1: T(n) = Theta(n^{log_b(a)})
        return sp.pretty(nlogba, use_unicode=False)
    elif ratio is sp.oo or ratio == sp.oo:
        # Case 3: T(n) = Theta(f(n))
        return sp.pretty(f_expr, use_unicode=False)
    elif ratio.is_constant() and ratio != 0:
        # Check for log factor
        # Try f(n) / (n^{log_b(a)} * log_b(n))
        logb_n = sp.log(n, b)
        try:
            ratio2 = sp.limit(f_expr / (nlogba * logb_n), n, sp.oo)
            if ratio2.is_constant() and ratio2 != 0:
                # f(n) = Theta(n^{log_b(a)} * log n) -> T(n) = Theta(n^{log_b(a)} * log^2 n)
                return sp.pretty(nlogba * logb_n ** 2, use_unicode=False)
        except Exception:
            pass
        # f(n) = Theta(n^{log_b(a)})    -> T(n) = Theta(n^{log_b(a)} * log n)
        return sp.pretty(nlogba * logb_n, use_unicode=False)
    else:
        # Cannot determine cleanly
        return None


def cmd_solve_recurrence(args):
    expr_text = args.recurrence
    initial = args.initial

    syms = _make_symbols()
    n = syms["n"]
    T_func = sp.Function("T")

    # Build the recurrence equation for rsolve
    # The user writes:  T(n) = 2*T(n/2) + n
    # We need:          T(n) - 2*T(n/2) - n = 0
    # or:               T(n) = 2*T(n/2) + n

    # Try rsolve first
    try:
        # Parse left and right sides
        cleaned = expr_text.replace("^", "**")
        if "=" in cleaned:
            lhs_str, rhs_str = cleaned.split("=", 1)
            lhs_str = lhs_str.strip()
            rhs_str = rhs_str.strip()
        else:
            # Assume form like T(n) = ...
            print(
                "Error: Recurrence must contain '=' (e.g. T(n) = 2*T(n/2) + n)",
                file=sys.stderr,
            )
            sys.exit(1)

        lhs = sp.sympify(lhs_str, locals=syms)
        rhs = sp.sympify(rhs_str, locals=syms)
        eq = sp.Eq(lhs, rhs)

        if initial:
            init_func, init_arg, init_val = _parse_initial_condition(initial, syms)
            ics = {T_func(init_arg): init_val}
        else:
            ics = {}

        result = sp.rsolve(eq, T_func(n), ics)
        if result is not None:
            simplified = sp.simplify(result)
            print(sp.pretty(simplified, use_unicode=False))
            return

    except (sp.SympifyError, TypeError, ValueError, NotImplementedError):
        pass
    except Exception as exc:
        pass  # Fall through to master theorem

    # Fallback: master theorem pattern matching
    mt_result = _master_theorem_solve(expr_text, syms)
    if mt_result:
        # If we have an initial condition that sets T(1)=0, we may need to subtract the base
        if initial:
            init_func, init_arg, init_val = _parse_initial_condition(initial, syms)
            if init_val == 0:
                pass  # Already T(1)=0, master theorem result is valid
        print(mt_result)
        return

    print(
        "Error: Could not solve recurrence. Neither rsolve nor master-theorem "
        "pattern matching succeeded.",
        file=sys.stderr,
    )
    sys.exit(1)


def cmd_expand(args):
    expr, _ = _parse_expr(args.expression)
    result = sp.expand(expr)
    print(sp.pretty(result, use_unicode=False))


def cmd_factor(args):
    expr, _ = _parse_expr(args.expression)
    result = sp.factor(expr)
    print(sp.pretty(result, use_unicode=False))


def cmd_compare_growth(args):
    f_expr, syms = _parse_expr(args.expr1)
    g_expr, _ = _parse_expr(args.expr2, syms)
    n = syms["n"]

    try:
        ratio = sp.limit(f_expr / g_expr, n, sp.oo)
    except Exception:
        print(
            "Error: Could not compute limit for comparing growth rates.",
            file=sys.stderr,
        )
        sys.exit(1)

    if ratio == 0:
        print(f"{args.expr1} grows slower than {args.expr2} (limit = 0)")
    elif ratio is sp.oo or ratio == sp.oo:
        print(f"{args.expr1} grows faster than {args.expr2} (limit = infinity)")
    elif ratio.is_constant() and ratio != 0:
        print(
            f"{args.expr1} and {args.expr2} grow at the same rate "
            f"(limit = {sp.pretty(ratio, use_unicode=False)})"
        )
    else:
        print(
            f"Growth comparison inconclusive "
            f"(limit = {sp.pretty(ratio, use_unicode=False)})"
        )


def cmd_plot_growth(args):
    func_strings = [f.strip() for f in args.functions.split(",")]
    syms = _make_symbols()
    n = syms["n"]

    n_max = args.n_max
    n_vals = np.arange(1, n_max + 1, dtype=np.float64)

    # Compile each function to a numpy-callable lambda
    parsed = []
    for fs in func_strings:
        expr, _ = _parse_expr(fs, syms)
        f_lambda = sp.lambdify(n, expr, modules="numpy")
        try:
            y_vals = f_lambda(n_vals)
            # Replace NaN/Inf with None so they don't break the plot
            y_vals = np.where(np.isfinite(y_vals), y_vals, np.nan)
            parsed.append((fs, y_vals))
        except Exception as exc:
            print(
                f"Warning: Could not evaluate '{fs}' over range: {exc}",
                file=sys.stderr,
            )

    if not parsed:
        print("Error: No functions could be evaluated.", file=sys.stderr)
        sys.exit(1)

    # Auto-detect log scale for y-axis
    all_finite = np.concatenate([v for _, v in parsed])
    all_finite = all_finite[np.isfinite(all_finite)]
    use_log_y = False
    if len(all_finite) > 0:
        pos = all_finite[all_finite > 0]
        if len(pos) > 0:
            rng = np.log10(np.max(pos)) - np.log10(np.min(pos))
            if rng > 3:
                use_log_y = True

    plt.figure(figsize=(10, 6))
    for label, y_vals in parsed:
        plt.plot(n_vals, y_vals, linewidth=2, label=label)

    plt.xlabel("n", fontsize=12)
    plt.ylabel("f(n)", fontsize=12)
    plt.title("Growth Rate Comparison", fontsize=14)
    if use_log_y:
        plt.yscale("log")
        plt.ylabel("f(n) [log scale]", fontsize=12)
    plt.legend(fontsize=10, loc="upper left")
    plt.grid(True, alpha=0.3)
    plt.tight_layout()

    if args.output:
        plt.savefig(args.output, dpi=150)
        print(f"Plot saved to {args.output}")
    else:
        plt.show()

    plt.close()


# ---------------------------------------------------------------------------
# Argparse setup
# ---------------------------------------------------------------------------

def _add_var_argument(subparser, default="x"):
    subparser.add_argument(
        "--var",
        default=default,
        help=f"Variable to operate with respect to (default: {default}).",
    )


def main():
    parser = argparse.ArgumentParser(
        description="Math helper for symbolic manipulation, limits, "
        "recurrences, and growth analysis.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    # simplify
    p = sub.add_parser("simplify", help="Simplify a symbolic expression.")
    p.add_argument("expression", help="Expression to simplify.")
    p.set_defaults(func=cmd_simplify)

    # derivative
    p = sub.add_parser("derivative", help="Compute the derivative of an expression.")
    p.add_argument("expression", help="Expression to differentiate.")
    _add_var_argument(p)
    p.set_defaults(func=cmd_derivative)

    # integral
    p = sub.add_parser(
        "integral", help="Compute indefinite or definite integral."
    )
    p.add_argument("expression", help="Expression to integrate.")
    _add_var_argument(p)
    p.add_argument(
        "--definite",
        nargs=2,
        metavar=("A", "B"),
        help="Compute definite integral from A to B.",
    )
    p.set_defaults(func=cmd_integral)

    # limit
    p = sub.add_parser("limit", help="Compute a limit.")
    p.add_argument("expression", help="Expression.")
    p.add_argument("var", help="Variable.")
    p.add_argument("point", help="Point to approach (use 'oo' for infinity).")
    p.set_defaults(func=cmd_limit)

    # solve-recurrence
    p = sub.add_parser(
        "solve-recurrence",
        help="Solve a recurrence relation (rsolve or master theorem).",
    )
    p.add_argument("recurrence", help="Recurrence, e.g. 'T(n) = 2*T(n/2) + n'.")
    p.add_argument(
        "--initial",
        default=None,
        help="Initial condition, e.g. 'T(1)=0'.",
    )
    p.set_defaults(func=cmd_solve_recurrence)

    # plot-growth
    p = sub.add_parser(
        "plot-growth", help="Plot growth rates of one or more functions."
    )
    p.add_argument(
        "--functions",
        required=True,
        help="Comma-separated list of functions of n, e.g. 'n**2, n*log(n), 2**n'.",
    )
    p.add_argument("--n-max", type=int, required=True, help="Maximum n value.")
    p.add_argument(
        "--output",
        default=None,
        help="Output file (e.g. growth.png). If omitted, display interactively.",
    )
    p.set_defaults(func=cmd_plot_growth)

    # compare-growth
    p = sub.add_parser(
        "compare-growth", help="Compare asymptotic growth of two functions."
    )
    p.add_argument("expr1", help="First function of n.")
    p.add_argument("expr2", help="Second function of n.")
    p.set_defaults(func=cmd_compare_growth)

    # expand
    p = sub.add_parser("expand", help="Expand a symbolic expression.")
    p.add_argument("expression", help="Expression to expand.")
    p.set_defaults(func=cmd_expand)

    # factor
    p = sub.add_parser("factor", help="Factor a symbolic expression.")
    p.add_argument("expression", help="Expression to factor.")
    p.set_defaults(func=cmd_factor)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
