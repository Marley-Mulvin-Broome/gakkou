#!/usr/bin/env bash
set -uo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
BOLD='\033[1m'
NC='\033[0m'

PASSED=0
FAILED=0
FAILED_NAMES=()

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MATH_HELPER="$SCRIPT_DIR/scripts/math_helper.py"
PLOT_FILE="/tmp/test_math_helper_growth.png"

# ---------------------------------------------------------------------------
# Setup / teardown
# ---------------------------------------------------------------------------

cleanup() {
    rm -f "$PLOT_FILE"
}

trap cleanup EXIT

# ---------------------------------------------------------------------------
# Low-level helpers
# ---------------------------------------------------------------------------

run_math() {
    python3 "$MATH_HELPER" "$@"
}

run_math_capture() {
    python3 "$MATH_HELPER" "$@" 2>&1 || true
}

# Check that captured output (first arg) contains every subsequent pattern.
check_contains() {
    local out="$1"
    shift
    local pat
    for pat in "$@"; do
        echo "$out" | grep -qi "$pat" || return 1
    done
}

# Returns 0 if stdout does NOT contain Python traceback
assert_no_traceback() {
    local out
    out=$(run_math_capture "$@")
    echo "$out" | grep -q "Traceback (most recent call last)" && return 1
    return 0
}

# Returns 0 if command succeeds (exit code 0)
assert_succeeds() {
    local rc=0
    python3 "$MATH_HELPER" "$@" > /dev/null 2>&1 || rc=$?
    return "$rc"
}

# Returns 0 if command fails (exit code != 0)
assert_fails() {
    ! assert_succeeds "$@"
}

# ---------------------------------------------------------------------------
# Test runner
# ---------------------------------------------------------------------------

run_test() {
    local name="$1"
    shift
    printf "  %-52s " "$name ..."
    if "$@"; then
        echo -e "${GREEN}PASS${NC}"
        ((PASSED++))
    else
        echo -e "${RED}FAIL${NC}"
        ((FAILED++))
        FAILED_NAMES+=("$name")
    fi
}

# ---------------------------------------------------------------------------
# Test functions — Simplify
# ---------------------------------------------------------------------------

test_simplify_log_combination() {
    local out
    out=$(run_math_capture simplify "log(x**2) + log(x**3) - log(x)")
    check_contains "$out" "4*log(x)"
}

test_simplify_difference_of_squares() {
    local out
    out=$(run_math_capture simplify "(x+1)*(x-1)")
    check_contains "$out" "x" "1"
}

# ---------------------------------------------------------------------------
# Test functions — Derivative
# ---------------------------------------------------------------------------

test_derivative_product_rule() {
    local out
    out=$(run_math_capture derivative "x**2 * log(x)")
    check_contains "$out" "2*x*log(x)" "x"
}

test_derivative_exp() {
    local out
    out=$(run_math_capture derivative "e**x")
    check_contains "$out" "e**x"
}

test_derivative_custom_var() {
    local out
    out=$(run_math_capture derivative "y**3" --var y)
    check_contains "$out" "3*y" "2"
}

# ---------------------------------------------------------------------------
# Test functions — Integral
# ---------------------------------------------------------------------------

test_integral_indefinite_log() {
    local out
    out=$(run_math_capture integral "log(x)")
    check_contains "$out" "x*log(x)" "x"
}

test_integral_definite_x_1_to_5() {
    local out
    out=$(run_math_capture integral "x" --definite 1 5)
    check_contains "$out" "12"
}

# ---------------------------------------------------------------------------
# Test functions — Limit
# ---------------------------------------------------------------------------

test_limit_n2_over_2n_inf() {
    local out
    out=$(run_math_capture limit "n**2 / 2**n" n oo)
    check_contains "$out" "0"
}

test_limit_sin_x_over_x_zero() {
    local out
    out=$(run_math_capture limit "sin(x)/x" x 0)
    check_contains "$out" "1"
}

test_limit_1_over_x_inf() {
    local out
    out=$(run_math_capture limit "1/x" x oo)
    check_contains "$out" "0"
}

# ---------------------------------------------------------------------------
# Test functions — Solve Recurrence
# ---------------------------------------------------------------------------

test_recurrence_merge_sort() {
    local out
    out=$(run_math_capture solve-recurrence "T(n) = 2*T(n/2) + n" --initial "T(1)=0")
    check_contains "$out" "n*log(n)" "log(2)"
}

# ---------------------------------------------------------------------------
# Test functions — Compare Growth
# ---------------------------------------------------------------------------

test_compare_nlogn_vs_n2() {
    local out
    out=$(run_math_capture compare-growth "n*log(n)" "n**2")
    check_contains "$out" "n*log(n)" "slower"
}

test_compare_2n_vs_n10() {
    local out
    out=$(run_math_capture compare-growth "2**n" "n**10")
    check_contains "$out" "n**10" "faster"
}

# ---------------------------------------------------------------------------
# Test functions — Expand
# ---------------------------------------------------------------------------

test_expand_cube() {
    local out
    out=$(run_math_capture expand "(x+1)**3")
    check_contains "$out" "x" "3*x" "1"
}

# ---------------------------------------------------------------------------
# Test functions — Factor
# ---------------------------------------------------------------------------

test_factor_diff_of_squares() {
    local out
    out=$(run_math_capture factor "x**2 - 1")
    check_contains "$out" "(x - 1)" "(x + 1)"
}

# ---------------------------------------------------------------------------
# Test functions — Plot Growth
# ---------------------------------------------------------------------------

test_plot_growth_creates_file() {
    rm -f "$PLOT_FILE"
    python3 "$MATH_HELPER" plot-growth --functions "n**2" --n-max 20 --output "$PLOT_FILE" > /dev/null 2>&1 || return 1
    [ -f "$PLOT_FILE" ] || return 1
    [ -s "$PLOT_FILE" ] || return 1
    rm -f "$PLOT_FILE"
}

# ---------------------------------------------------------------------------
# Test functions — Error Handling
# ---------------------------------------------------------------------------

test_error_invalid_expression() {
    local out
    out=$(run_math_capture simplify "^^^invalid(((^^^")
    assert_no_traceback simplify "^^^invalid(((^^^"
    echo "$out" | grep -qE "(error|Error|invalid|Invalid|cannot|unrecogni)" || return 1
}

test_error_unknown_command() {
    local out
    out=$(run_math_capture nonexistent-command "x**2")
    assert_no_traceback nonexistent-command "x**2"
    echo "$out" | grep -qE "(error|Error|usage|Usage|unknown|Unknown|unrecogni)" || return 1
}

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

main() {
    echo "Math Helper CLI Test Suite"
    echo "=========================="
    echo ""

    # ---- Simplify ----
    echo -e "${YELLOW}[ Simplify ]${NC}"
    run_test test_simplify_log_combination test_simplify_log_combination
    run_test test_simplify_difference_of_squares test_simplify_difference_of_squares
    echo ""

    # ---- Derivative ----
    echo -e "${YELLOW}[ Derivative ]${NC}"
    run_test test_derivative_product_rule test_derivative_product_rule
    run_test test_derivative_exp test_derivative_exp
    run_test test_derivative_custom_var test_derivative_custom_var
    echo ""

    # ---- Integral ----
    echo -e "${YELLOW}[ Integral ]${NC}"
    run_test test_integral_indefinite_log test_integral_indefinite_log
    run_test test_integral_definite_x_1_to_5 test_integral_definite_x_1_to_5
    echo ""

    # ---- Limit ----
    echo -e "${YELLOW}[ Limit ]${NC}"
    run_test test_limit_n2_over_2n_inf test_limit_n2_over_2n_inf
    run_test test_limit_sin_x_over_x_zero test_limit_sin_x_over_x_zero
    run_test test_limit_1_over_x_inf test_limit_1_over_x_inf
    echo ""

    # ---- Solve Recurrence ----
    echo -e "${YELLOW}[ Solve Recurrence ]${NC}"
    run_test test_recurrence_merge_sort test_recurrence_merge_sort
    echo ""

    # ---- Compare Growth ----
    echo -e "${YELLOW}[ Compare Growth ]${NC}"
    run_test test_compare_nlogn_vs_n2 test_compare_nlogn_vs_n2
    run_test test_compare_2n_vs_n10 test_compare_2n_vs_n10
    echo ""

    # ---- Expand ----
    echo -e "${YELLOW}[ Expand ]${NC}"
    run_test test_expand_cube test_expand_cube
    echo ""

    # ---- Factor ----
    echo -e "${YELLOW}[ Factor ]${NC}"
    run_test test_factor_diff_of_squares test_factor_diff_of_squares
    echo ""

    # ---- Plot Growth ----
    echo -e "${YELLOW}[ Plot Growth ]${NC}"
    run_test test_plot_growth_creates_file test_plot_growth_creates_file
    echo ""

    # ---- Error Handling ----
    echo -e "${YELLOW}[ Error Handling ]${NC}"
    run_test test_error_invalid_expression test_error_invalid_expression
    run_test test_error_unknown_command test_error_unknown_command
    echo ""

    # ---- Summary ----
    local total=$((PASSED + FAILED))
    echo "==================================="
    printf "Results: ${GREEN}%d${NC}/${BOLD}%d${NC} tests passed\n" "$PASSED" "$total"
    if [ "$FAILED" -gt 0 ]; then
        echo -ne "Failed: "
        local first=true
        for name in "${FAILED_NAMES[@]}"; do
            if [ "$first" = true ]; then
                first=false
            else
                echo -n ", "
            fi
            echo -ne "${RED}$name${NC}"
        done
        echo ""
    fi

    if [ "$FAILED" -gt 0 ]; then
        exit 1
    fi
    exit 0
}

main "$@"
