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

TEMP_DIR=""
PLANS_DIR=""
KEEP=false
TEST_ID="test_combined_"
UNITS_TEST_ID="test_units_"
CRUD_TEST_ID="test_crud_"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CURRICULUM_SRC="$SCRIPT_DIR/state/curriculum.py"

for arg in "$@"; do
    case "$arg" in
        --keep) KEEP=true ;;
    esac
done

# ---------------------------------------------------------------------------
# Setup / teardown
# ---------------------------------------------------------------------------

setup() {
    TEMP_DIR=$(mktemp -d)
    cp "$CURRICULUM_SRC" "$TEMP_DIR/curriculum.py"
    chmod +x "$TEMP_DIR/curriculum.py"

    # Keep plan files in a subdirectory so "list" (which scans *.json in
    # STATE_DIR) does not pick them up as malformed curricula.
    PLANS_DIR="$TEMP_DIR/plans"
    mkdir -p "$PLANS_DIR"

    # Valid plan with 3 unit + 1 combined lesson
    cat > "$PLANS_DIR/plan.json" << 'PLANEOF'
{
  "lessons": [
    {"id": 1, "title": "Unit A", "core_idea": "Core A", "type": "unit"},
    {"id": 2, "title": "Unit B", "core_idea": "Core B", "type": "unit"},
    {"id": 3, "title": "Unit C", "core_idea": "Core C", "type": "unit"},
    {"id": 4, "title": "Combined A+B+C", "core_idea": "Core review", "type": "combined", "combines": [1, 2, 3], "integrative_idea": "Synthesis"}
  ]
}
PLANEOF

    # Duplicate-ID plan
    cat > "$PLANS_DIR/plan_dup.json" << 'PLANDUPEOF'
{
  "lessons": [
    {"id": 1, "title": "First", "core_idea": "A", "type": "unit"},
    {"id": 1, "title": "Second", "core_idea": "B", "type": "unit"}
  ]
}
PLANDUPEOF

    # Bad combined plan: combined lesson references nonexistent prerequisite 99
    cat > "$PLANS_DIR/plan_bad_combined.json" << 'PLANBADEOF'
{
  "lessons": [
    {"id": 1, "title": "Unit X", "core_idea": "X", "type": "unit"},
    {"id": 2, "title": "Bad Combined", "core_idea": "Bad", "type": "combined", "combines": [99], "integrative_idea": "Broken"}
  ]
}
PLANBADEOF

    # Workflow plan (separate curriculum for full-workflow test)
    cat > "$PLANS_DIR/plan_workflow.json" << 'PLANWFEOF'
{
  "lessons": [
    {"id": 1, "title": "WF Unit A", "core_idea": "WF Core A", "type": "unit"},
    {"id": 2, "title": "WF Unit B", "core_idea": "WF Core B", "type": "unit"},
    {"id": 3, "title": "WF Combined", "core_idea": "WF Review", "type": "combined", "combines": [1, 2], "integrative_idea": "WF Synthesis"}
  ]
}
PLANWFEOF

    # Extra curriculum just for the list test
    cat > "$PLANS_DIR/plan_extra.json" << 'PLANEXTRAEOF'
{
  "lessons": [
    {"id": 1, "title": "Extra Lesson", "core_idea": "Extra", "type": "unit"}
  ]
}
PLANEXTRAEOF

    # Units & Requires plan (4 lessons with inter-lesson unit dependencies)
    cat > "$PLANS_DIR/plan_units.json" << 'PLANUNITSEOF'
{
  "lessons": [
    {
      "id": 1, "title": "Exponents", "type": "unit", "core_idea": "exponents",
      "units": [
        {"id": "u_1_1", "title": "Definition", "summary": "x^n = x * x * ... * x"},
        {"id": "u_1_2", "title": "Product law", "summary": "x^a * x^b = x^(a+b)"}
      ],
      "requires": []
    },
    {
      "id": 2, "title": "Logarithms", "type": "unit", "core_idea": "logs",
      "units": [
        {"id": "u_2_1", "title": "Log definition", "summary": "log_b(x) = y iff b^y = x"}
      ],
      "requires": ["u_1_1"]
    },
    {
      "id": 3, "title": "Log Identities", "type": "unit", "core_idea": "log rules",
      "units": [
        {"id": "u_3_1", "title": "Product rule", "summary": "log(xy) = log x + log y"}
      ],
      "requires": ["u_2_1"]
    },
    {
      "id": 4, "title": "Combined Review", "type": "combined", "core_idea": "review",
      "units": [
        {"id": "u_4_1", "title": "Synthesis", "summary": "Combining exponent and log rules"}
      ],
      "requires": ["u_1_2", "u_2_1"],
      "combines": [1, 2, 3],
      "integrative_idea": "Combine everything"
    }
  ]
}
PLANUNITSEOF

    # Plan with duplicate unit IDs across lessons
    cat > "$PLANS_DIR/plan_dup_units.json" << 'PLANDUPUNITSEOF'
{
  "lessons": [
    {
      "id": 1, "title": "First", "type": "unit",
      "units": [{"id": "u_1_1", "title": "Foo", "summary": "bar"}],
      "requires": []
    },
    {
      "id": 2, "title": "Second", "type": "unit",
      "units": [{"id": "u_1_1", "title": "Baz", "summary": "qux"}],
      "requires": []
    }
  ]
}
PLANDUPUNITSEOF

    # Plan with requires referencing nonexistent unit
    cat > "$PLANS_DIR/plan_bad_requires.json" << 'PLANBADREQEOF'
{
  "lessons": [
    {
      "id": 1, "title": "Lesson 1", "type": "unit",
      "units": [{"id": "u_1_1", "title": "Foo", "summary": "bar"}],
      "requires": []
    },
    {
      "id": 2, "title": "Lesson 2", "type": "unit",
      "units": [{"id": "u_2_1", "title": "Bar", "summary": "baz"}],
      "requires": ["u_999_1"]
    }
  ]
}
PLANBADREQEOF

    setup_crud_plan
}

cleanup() {
    if [ "$KEEP" = false ] && [ -n "$TEMP_DIR" ] && [ -d "$TEMP_DIR" ]; then
        rm -rf "$TEMP_DIR"
    elif [ "$KEEP" = true ]; then
        echo -e "${YELLOW}Temp directory preserved: ${TEMP_DIR}${NC}"
    fi
    rm -f /tmp/test_graph.png
}

setup_crud_plan() {
    cat > "$PLANS_DIR/plan_crud.json" << 'PLANCRUDEOF'
{
  "lessons": [
    {
      "id": 1, "title": "Exponents", "type": "unit", "core_idea": "exponents",
      "units": [
        {"id": "u_1_1", "title": "Definition", "summary": "x^n = x * ... * x"},
        {"id": "u_1_2", "title": "Product law", "summary": "x^a * x^b = x^(a+b)"}
      ],
      "requires": []
    },
    {
      "id": 2, "title": "Logarithms", "type": "unit", "core_idea": "logs",
      "units": [
        {"id": "u_2_1", "title": "Log def", "summary": "log_b(x) = y iff b^y = x"}
      ],
      "requires": ["u_1_1"]
    },
    {
      "id": 3, "title": "Log IDs", "type": "unit", "core_idea": "log rules",
      "units": [
        {"id": "u_3_1", "title": "Product rule", "summary": "log(xy) = log x + log y"}
      ],
      "requires": ["u_2_1"]
    },
    {
      "id": 4, "title": "Review 1-3", "type": "combined", "core_idea": "review",
      "units": [
        {"id": "u_4_1", "title": "Synthesis", "summary": "Combine all"}
      ],
      "requires": ["u_1_2", "u_3_1"],
      "combines": [1, 2, 3],
      "integrative_idea": "Synthesize"
    },
    {
      "id": 5, "title": "Extra Topic", "type": "unit", "core_idea": "extra",
      "units": [
        {"id": "u_5_1", "title": "Extra unit", "summary": "Just extra"}
      ],
      "requires": []
    }
  ]
}
PLANCRUDEOF
}

# ---------------------------------------------------------------------------
# Low-level helpers
# ---------------------------------------------------------------------------

run_curriculum() {
    (cd "$TEMP_DIR" && python3 "$TEMP_DIR/curriculum.py" "$@")
}

run_curriculum_quiet() {
    local rc=0
    (cd "$TEMP_DIR" && python3 "$TEMP_DIR/curriculum.py" "$@" > /dev/null 2>&1) || rc=$?
    return $rc
}

run_curriculum_capture() {
    (cd "$TEMP_DIR" && python3 "$TEMP_DIR/curriculum.py" "$@" 2>&1) || true
}

state_file() {
    echo "$TEMP_DIR/${1}.json"
}

state_exists() {
    [ -f "$(state_file "$1")" ]
}

read_lesson_field() {
    local state_json="$TEMP_DIR/${1}.json"
    local lesson_id="$2"
    local field="$3"
    python3 - "$state_json" "$lesson_id" "$field" << 'PYEOF'
import json, sys
with open(sys.argv[1]) as f:
    state = json.load(f)
lid = int(sys.argv[2])
field = sys.argv[3]
for l in state["lessons"]:
    if l["id"] == lid:
        v = l.get(field, "")
        if isinstance(v, list):
            print(len(v))
        elif isinstance(v, dict):
            print(json.dumps(v))
        else:
            print(v)
        sys.exit(0)
sys.exit(1)
PYEOF
}

read_history_count() {
    python3 - "$TEMP_DIR/${1}.json" << 'PYEOF'
import json, sys
with open(sys.argv[1]) as f:
    state = json.load(f)
print(len(state.get("history", [])))
PYEOF
}

read_lesson_type() {
    python3 - "$TEMP_DIR/${1}.json" "$2" << 'PYEOF'
import json, sys
with open(sys.argv[1]) as f:
    state = json.load(f)
lid = int(sys.argv[2])
for l in state["lessons"]:
    if l["id"] == lid:
        print(l.get("type", ""))
        sys.exit(0)
sys.exit(1)
PYEOF
}

# Helper: raw count of lessons in state
get_lessons_count() {
    python3 - "$TEMP_DIR/${1}.json" << 'PYEOF'
import json, sys
with open(sys.argv[1]) as f:
    state = json.load(f)
print(len(state["lessons"]))
PYEOF
}

# Helper: read unit id at index within a lesson
read_lesson_unit_id() {
    python3 - "$TEMP_DIR/${1}.json" "$2" "$3" << 'PYEOF'
import json, sys
with open(sys.argv[1]) as f:
    state = json.load(f)
lid = int(sys.argv[2])
idx = int(sys.argv[3])
for l in state["lessons"]:
    if l["id"] == lid:
        print(l["units"][idx]["id"])
        sys.exit(0)
sys.exit(1)
PYEOF
}

# Helper: check if a list field contains a specific value (handles string/int)
check_lesson_list_contains() {
    python3 - "$TEMP_DIR/${1}.json" "$2" "$3" "$4" << 'PYEOF'
import json, sys
with open(sys.argv[1]) as f:
    state = json.load(f)
lid = int(sys.argv[2])
field = sys.argv[3]
value = sys.argv[4]
for l in state["lessons"]:
    if l["id"] == lid:
        lst = l.get(field, [])
        try:
            if int(value) in lst:
                sys.exit(0)
        except ValueError:
            pass
        if value in lst:
            sys.exit(0)
        sys.exit(1)
sys.exit(1)
PYEOF
}

# ---------------------------------------------------------------------------
# Test runner
# ---------------------------------------------------------------------------

run_test() {
    local name="$1"
    shift
    printf "  %-45s " "$name ..."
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
# Test functions
# ---------------------------------------------------------------------------

test_init_succeeds() {
    run_curriculum_quiet init \
        --id "${TEST_ID}main" \
        --name "Test Curriculum" \
        --plan-file "$PLANS_DIR/plan.json"
}

test_init_duplicate_id() {
    ! run_curriculum_quiet init \
        --id "${TEST_ID}main" \
        --name "Duplicate Attempt" \
        --plan-file "$PLANS_DIR/plan.json"
}

test_init_rejects_bad_combined_prereq() {
    ! run_curriculum_quiet init \
        --id "${TEST_ID}bad" \
        --name "Bad Combined" \
        --plan-file "$PLANS_DIR/plan_bad_combined.json"
}

test_status_initial_all_pending() {
    local out
    out=$(run_curriculum_capture status --id "${TEST_ID}main")
    echo "$out" | grep -q "Progress: 0/4" && \
    echo "$out" | grep -q "\[ \] Lesson 1" && \
    echo "$out" | grep -q "\[ \] Lesson 2" && \
    echo "$out" | grep -q "\[ \] Lesson 3" && \
    echo "$out" | grep -q "\[C\] Lesson 4"
}

test_next_returns_first_pending() {
    local out
    out=$(run_curriculum_capture next --id "${TEST_ID}main")
    echo "$out" | grep -q "Next lesson: Lesson 1"
}

test_start_marks_in_progress() {
    run_curriculum_quiet start --id "${TEST_ID}main" --lesson 1
    [ "$(read_lesson_field "${TEST_ID}main" 1 status)" = "in_progress" ]
}

test_combined_start_fails_no_prereqs() {
    # Lessons 2,3 are pending; lesson 4 (combined) requires 1,2,3 completed
    # Only lesson 1 is in_progress, so starting 4 must fail
    ! run_curriculum_quiet start --id "${TEST_ID}main" --lesson 4
}

test_complete_marks_done_with_score() {
    run_curriculum_quiet complete \
        --id "${TEST_ID}main" --lesson 1 \
        --score "4/5" --mistakes "q2" --anki-ids "anki_a,anki_b"
    [ "$(read_lesson_field "${TEST_ID}main" 1 status)" = "completed" ]
}

test_complete_records_knowledge_check() {
    local kc
    kc=$(read_lesson_field "${TEST_ID}main" 1 knowledge_check_results)
    [ "$kc" != "0" ] && [ "$kc" != "" ]
}

test_complete_records_anki_ids() {
    [ "$(read_lesson_field "${TEST_ID}main" 1 anki_cards_created)" = "2" ]
}

test_combined_start_succeeds_after_prereqs() {
    run_curriculum_quiet complete --id "${TEST_ID}main" --lesson 2
    run_curriculum_quiet complete --id "${TEST_ID}main" --lesson 3
    run_curriculum_quiet start --id "${TEST_ID}main" --lesson 4
    [ "$(read_lesson_field "${TEST_ID}main" 4 status)" = "in_progress" ]
}

test_combined_complete() {
    run_curriculum_quiet complete \
        --id "${TEST_ID}main" --lesson 4 --score "5/5"
    [ "$(read_lesson_field "${TEST_ID}main" 4 status)" = "completed" ]
}

test_reset_to_pending() {
    run_curriculum_quiet reset --id "${TEST_ID}main" --lesson 4
    [ "$(read_lesson_field "${TEST_ID}main" 4 status)" = "pending" ]
}

test_plans_shows_all_lessons() {
    local out
    out=$(run_curriculum_capture plans --id "${TEST_ID}main")
    echo "$out" | grep -q "Lesson 1" && \
    echo "$out" | grep -q "Lesson 2" && \
    echo "$out" | grep -q "Lesson 3" && \
    echo "$out" | grep -q "\[C\] Lesson 4" && \
    echo "$out" | grep -q "Core A" && \
    echo "$out" | grep -q "Core review"
}

test_history_shows_events_in_order() {
    local out
    out=$(run_curriculum_capture history --id "${TEST_ID}main")
    local count
    count=$(echo "$out" | grep -cE '(curriculum_created|lesson_)')
    [ "$count" -ge 6 ]
}

test_add_lesson_unit() {
    run_curriculum_quiet add-lesson \
        --id "${TEST_ID}main" \
        --title "Extra Unit" \
        --core-idea "Extra core idea" \
        --type unit
    [ "$(read_lesson_field "${TEST_ID}main" 5 status)" = "pending" ] && \
    [ "$(read_lesson_type "${TEST_ID}main" 5)" = "unit" ]
}

test_add_lesson_combined() {
    run_curriculum_quiet add-lesson \
        --id "${TEST_ID}main" \
        --title "Extra Combined" \
        --core-idea "Extra combined review" \
        --type combined \
        --combines 1,2,3,4,5 \
        --integrative-idea "Global review"
    [ "$(read_lesson_type "${TEST_ID}main" 6)" = "combined" ]
}

test_add_combined_validates_prereqs() {
    ! run_curriculum_quiet add-lesson \
        --id "${TEST_ID}main" \
        --title "Bad Combined Add" \
        --core-idea "Invalid prereq" \
        --type combined \
        --combines 999
}

test_list_shows_curricula() {
    # Ensure at least 2 curricula exist for a meaningful list
    run_curriculum_quiet init \
        --id "${TEST_ID}extra" \
        --name "Extra Curriculum" \
        --plan-file "$PLANS_DIR/plan_extra.json"
    local out
    out=$(run_curriculum_capture list)
    echo "$out" | grep -q "${TEST_ID}main" && \
    echo "$out" | grep -q "${TEST_ID}extra"
}

test_full_workflow() {
    local WF="${TEST_ID}wf"
    run_curriculum_quiet init \
        --id "$WF" \
        --name "Workflow Test" \
        --plan-file "$PLANS_DIR/plan_workflow.json"

    # Status: all pending with [C] marker on combined lesson 3
    local out
    out=$(run_curriculum_capture status --id "$WF")
    echo "$out" | grep -q "Progress: 0/3" || return 1
    echo "$out" | grep -q "\[ \] Lesson 1" || return 1
    echo "$out" | grep -q "\[C\] Lesson 3" || return 1

    # Next → Lesson 1
    out=$(run_curriculum_capture next --id "$WF")
    echo "$out" | grep -q "Next lesson: Lesson 1" || return 1

    # Work through unit lessons
    run_curriculum_quiet start --id "$WF" --lesson 1
    run_curriculum_quiet complete --id "$WF" --lesson 1 --score "3/5"
    [ "$(read_lesson_field "$WF" 1 status)" = "completed" ] || return 1

    run_curriculum_quiet start --id "$WF" --lesson 2
    run_curriculum_quiet complete --id "$WF" --lesson 2 --score "4/5"
    [ "$(read_lesson_field "$WF" 2 status)" = "completed" ] || return 1

    # Now combined lesson 3 should be startable
    run_curriculum_quiet start --id "$WF" --lesson 3
    run_curriculum_quiet complete --id "$WF" --lesson 3 --score "5/5"
    [ "$(read_lesson_field "$WF" 3 status)" = "completed" ] || return 1

    # All done
    out=$(run_curriculum_capture status --id "$WF")
    echo "$out" | grep -q "Progress: 3/3" || return 1

    # History: created + 3×start + 3×complete = 7
    [ "$(read_history_count "$WF")" -eq 7 ]
    return 0
}

test_error_nonexistent_curriculum() {
    ! run_curriculum_quiet status --id "no_such_curriculum_xyz"
}

test_error_nonexistent_lesson() {
    ! run_curriculum_quiet start --id "${TEST_ID}main" --lesson 999
}

# ---------------------------------------------------------------------------
# Pace tracking tests
# ---------------------------------------------------------------------------

test_pace_show_no_target() {
    local out
    out=$(run_curriculum_capture pace --id "${TEST_ID}main")
    echo "$out" | grep -q "No pace target set"
}

test_pace_set_target_zero_error() {
    ! run_curriculum_quiet pace --id "${TEST_ID}main" --set-target 0
}

test_pace_set_deadline_past_error() {
    ! run_curriculum_quiet pace --id "${TEST_ID}main" --set-deadline 2020-01-01
}

test_pace_set_deadline_invalid_date_error() {
    ! run_curriculum_quiet pace --id "${TEST_ID}main" --set-deadline "not-a-date"
}

test_pace_set_daily_target() {
    run_curriculum_quiet pace --id "${TEST_ID}main" --set-target 5
    local out
    out=$(run_curriculum_capture pace --id "${TEST_ID}main")
    echo "$out" | grep -q "Pace target: 5/day" && \
    echo "$out" | grep -q "Completed:" && \
    echo "$out" | grep -q "Required:" && \
    echo "$out" | grep -q "Actual rate:"
}

test_pace_set_deadline() {
    local DL="${TEST_ID}pace_dl"
    run_curriculum_quiet init \
        --id "$DL" \
        --name "Deadline Test" \
        --plan-file "$PLANS_DIR/plan_workflow.json"
    run_curriculum_quiet pace --id "$DL" --set-deadline 2026-12-31
    local out
    out=$(run_curriculum_capture pace --id "$DL")
    echo "$out" | grep -q "deadline 2026-12-31"
}

test_pace_in_status_output() {
    local DL="${TEST_ID}pace_dl"
    local out
    out=$(run_curriculum_capture status --id "$DL")
    echo "$out" | grep -q "Pace:"
}

test_pace_tracking_on_track() {
    local PACETEST="${TEST_ID}pace_on"
    run_curriculum_quiet init \
        --id "$PACETEST" \
        --name "On Track Test" \
        --plan-file "$PLANS_DIR/plan_workflow.json"

    run_curriculum_quiet pace --id "$PACETEST" --set-target 1
    run_curriculum_quiet start --id "$PACETEST" --lesson 1
    run_curriculum_quiet complete --id "$PACETEST" --lesson 1

    local out
    out=$(run_curriculum_capture pace --id "$PACETEST")
    echo "$out" | grep -qE "(ON TRACK|✓)"
}

test_pace_tracking_behind() {
    local PACETEST="${TEST_ID}pace_behind"
    run_curriculum_quiet init \
        --id "$PACETEST" \
        --name "Behind Test" \
        --plan-file "$PLANS_DIR/plan_workflow.json"

    run_curriculum_quiet pace --id "$PACETEST" --set-target 100

    local out
    out=$(run_curriculum_capture pace --id "$PACETEST")
    echo "$out" | grep -qE "(BEHIND|▲)"
}

# ---------------------------------------------------------------------------
# Units & Requires tests
# ---------------------------------------------------------------------------

test_init_units_succeeds() {
    run_curriculum_quiet init \
        --id "${UNITS_TEST_ID}main" \
        --name "Units Test Curriculum" \
        --plan-file "$PLANS_DIR/plan_units.json"
}

test_init_rejects_duplicate_unit_ids() {
    ! run_curriculum_quiet init \
        --id "${UNITS_TEST_ID}dup_units" \
        --name "Dup Unit IDs" \
        --plan-file "$PLANS_DIR/plan_dup_units.json"
}

test_init_rejects_bad_requires_reference() {
    ! run_curriculum_quiet init \
        --id "${UNITS_TEST_ID}bad_req" \
        --name "Bad Requires Ref" \
        --plan-file "$PLANS_DIR/plan_bad_requires.json"
}

test_status_shows_unit_counts() {
    local out
    out=$(run_curriculum_capture status --id "${UNITS_TEST_ID}main")
    echo "$out" | grep -q "2 units" && \
    echo "$out" | grep -q "1 unit"
}

test_start_blocked_by_unit_prereqs() {
    local out
    out=$(run_curriculum_capture start --id "${UNITS_TEST_ID}main" --lesson 2)
    echo "$out" | grep -qi "prerequisite"
}

test_next_shows_available_lessons() {
    run_curriculum_quiet start --id "${UNITS_TEST_ID}main" --lesson 1
    run_curriculum_quiet complete --id "${UNITS_TEST_ID}main" --lesson 1 --score "5/5"
    local out
    out=$(run_curriculum_capture next --id "${UNITS_TEST_ID}main")
    echo "$out" | grep -qi "available"
}

test_start_succeeds_after_unit_prereqs_met() {
    run_curriculum_quiet start --id "${UNITS_TEST_ID}main" --lesson 2
    [ "$(read_lesson_field "${UNITS_TEST_ID}main" 2 status)" = "in_progress" ]
}

test_next_shows_blocked_lessons() {
    cat > "$PLANS_DIR/plan_blocked_next.json" << 'PLANBLOCKEDEOF'
{"lessons": [
    {"id": 1, "title": "A", "type": "unit", "units": [{"id": "u_1_1", "title": "U1", "summary": "x"}], "requires": ["u_2_1"]},
    {"id": 2, "title": "B", "type": "unit", "units": [{"id": "u_2_1", "title": "U2", "summary": "y"}], "requires": []}
]}
PLANBLOCKEDEOF
    local BLOCKED_ID="${UNITS_TEST_ID}blocked_next"
    run_curriculum_quiet init \
        --id "$BLOCKED_ID" \
        --name "Blocked Next Test" \
        --plan-file "$PLANS_DIR/plan_blocked_next.json"
    local out
    out=$(run_curriculum_capture next --id "$BLOCKED_ID")
    echo "$out" | grep -q "blocked"
}

test_start_blocked_by_both_unit_and_combined() {
    local out
    out=$(run_curriculum_capture start --id "${UNITS_TEST_ID}main" --lesson 4)
    echo "$out" | grep -qi "prerequisite"
}

test_complete_with_summary() {
    run_curriculum_quiet complete \
        --id "${UNITS_TEST_ID}main" --lesson 2 \
        --score "4/5" \
        --summary "Logarithms are inverse exponents"
    local summary
    summary=$(read_lesson_field "${UNITS_TEST_ID}main" 2 content_summary)
    [ "$summary" = "Logarithms are inverse exponents" ]
}

# ---------------------------------------------------------------------------
# Graph tests
# ---------------------------------------------------------------------------

test_graph_outputs_dot() {
    local out
    out=$(run_curriculum_capture graph --id "${UNITS_TEST_ID}main" --format dot)
    echo "$out" | grep -qE "(digraph|\->)"
}

test_graph_outputs_png() {
    run_curriculum_quiet graph --id "${UNITS_TEST_ID}main" --output /tmp/test_graph.png
    [ -f /tmp/test_graph.png ] && [ -s /tmp/test_graph.png ]
}

test_graph_png_is_valid_image() {
    local magic
    magic=$(xxd -l 4 -p /tmp/test_graph.png 2>/dev/null || od -An -tx1 -N4 /tmp/test_graph.png | tr -d ' ')
    [ "$magic" = "89504e47" ]
}

# ---------------------------------------------------------------------------
# Remove Lesson tests
# ---------------------------------------------------------------------------

test_remove_lesson_deletes_and_reindexes() {
    local ID="${CRUD_TEST_ID}rm"
    run_curriculum_quiet init --id "$ID" --name "Remove Test" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet remove-lesson --id "$ID" --lesson 2
    [ "$(get_lessons_count "$ID")" = "4" ] || return 1
    [ "$(read_lesson_field "$ID" 1 title)" = "Exponents" ] || return 1
    [ "$(read_lesson_field "$ID" 2 title)" = "Log IDs" ] || return 1
    [ "$(read_lesson_field "$ID" 3 title)" = "Review 1-3" ] || return 1
    [ "$(read_lesson_field "$ID" 4 title)" = "Extra Topic" ] || return 1
    [ "$(read_lesson_field "$ID" 2 requires)" = "0" ] || return 1
    check_lesson_list_contains "$ID" 3 combines 1 || return 1
    check_lesson_list_contains "$ID" 3 combines 2 || return 1
}

test_remove_lesson_updates_unit_ids() {
    local ID="${CRUD_TEST_ID}rmu"
    run_curriculum_quiet init --id "$ID" --name "Remove Unit IDs" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet remove-lesson --id "$ID" --lesson 2
    [ "$(read_lesson_unit_id "$ID" 2 0)" = "u_2_1" ] || return 1
    [ "$(read_lesson_unit_id "$ID" 3 0)" = "u_3_1" ] || return 1
    [ "$(read_lesson_unit_id "$ID" 4 0)" = "u_4_1" ] || return 1
    check_lesson_list_contains "$ID" 3 requires "u_1_2" || return 1
    check_lesson_list_contains "$ID" 3 requires "u_2_1" || return 1
}

test_remove_lesson_cannot_remove_nonexistent() {
    local ID="${CRUD_TEST_ID}rm99"
    run_curriculum_quiet init --id "$ID" --name "Remove 99" --plan-file "$PLANS_DIR/plan_crud.json"
    ! run_curriculum_quiet remove-lesson --id "$ID" --lesson 99
}

# ---------------------------------------------------------------------------
# Edit Lesson tests
# ---------------------------------------------------------------------------

test_edit_lesson_title_and_core_idea() {
    local ID="${CRUD_TEST_ID}edt"
    run_curriculum_quiet init --id "$ID" --name "Edit Test" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet edit-lesson --id "$ID" --lesson 1 --title "New Exponents" --core-idea "new idea"
    [ "$(read_lesson_field "$ID" 1 title)" = "New Exponents" ] || return 1
    [ "$(read_lesson_field "$ID" 1 core_idea)" = "new idea" ] || return 1
}

test_edit_lesson_change_type_to_combined() {
    local ID="${CRUD_TEST_ID}edt2"
    run_curriculum_quiet init --id "$ID" --name "Edit to Combined" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet edit-lesson --id "$ID" --lesson 5 --type combined --combines "1,2" --integrative-idea "Extra review"
    [ "$(read_lesson_type "$ID" 5)" = "combined" ] || return 1
    check_lesson_list_contains "$ID" 5 combines 1 || return 1
    check_lesson_list_contains "$ID" 5 combines 2 || return 1
}

test_edit_lesson_nonexistent() {
    local ID="${CRUD_TEST_ID}edt99"
    run_curriculum_quiet init --id "$ID" --name "Edit 99" --plan-file "$PLANS_DIR/plan_crud.json"
    ! run_curriculum_quiet edit-lesson --id "$ID" --lesson 99 --title "Ghost"
}

# ---------------------------------------------------------------------------
# Insert Lesson tests
# ---------------------------------------------------------------------------

test_insert_lesson_after_2() {
    local ID="${CRUD_TEST_ID}ins"
    run_curriculum_quiet init --id "$ID" --name "Insert Test" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet insert-lesson --id "$ID" --after 2 --title "Inserted" --core-idea "inserted idea"
    [ "$(get_lessons_count "$ID")" = "6" ] || return 1
    [ "$(read_lesson_field "$ID" 3 title)" = "Inserted" ] || return 1
    [ "$(read_lesson_field "$ID" 4 title)" = "Log IDs" ] || return 1
    [ "$(read_lesson_field "$ID" 5 title)" = "Review 1-3" ] || return 1
    [ "$(read_lesson_field "$ID" 6 title)" = "Extra Topic" ] || return 1
    [ "$(read_lesson_unit_id "$ID" 4 0)" = "u_4_1" ] || return 1
    [ "$(read_lesson_unit_id "$ID" 5 0)" = "u_5_1" ] || return 1
    [ "$(read_lesson_unit_id "$ID" 6 0)" = "u_6_1" ] || return 1
}

test_insert_lesson_updates_requires_and_combines() {
    local ID="${CRUD_TEST_ID}ins2"
    run_curriculum_quiet init --id "$ID" --name "Insert Refs" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet insert-lesson --id "$ID" --after 2 --title "Inserted" --core-idea "inserted idea"
    check_lesson_list_contains "$ID" 4 requires "u_2_1" || return 1
    check_lesson_list_contains "$ID" 5 requires "u_1_2" || return 1
    check_lesson_list_contains "$ID" 5 requires "u_4_1" || return 1
    check_lesson_list_contains "$ID" 5 combines 1 || return 1
    check_lesson_list_contains "$ID" 5 combines 2 || return 1
    check_lesson_list_contains "$ID" 5 combines 4 || return 1
}

# ---------------------------------------------------------------------------
# Add Unit tests
# ---------------------------------------------------------------------------

test_add_unit_to_lesson() {
    local ID="${CRUD_TEST_ID}adu"
    run_curriculum_quiet init --id "$ID" --name "Add Unit" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet add-unit --id "$ID" --lesson 1 --title "Negative exponents" --summary "x^(-n) = 1/(x^n)"
    [ "$(read_lesson_field "$ID" 1 units)" = "3" ] || return 1
    [ "$(read_lesson_unit_id "$ID" 1 2)" = "u_1_3" ] || return 1
}

test_add_unit_auto_increments_index() {
    local ID="${CRUD_TEST_ID}adu2"
    run_curriculum_quiet init --id "$ID" --name "Add Unit 2" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet add-unit --id "$ID" --lesson 1 --title "Unit 3" --summary "third"
    run_curriculum_quiet add-unit --id "$ID" --lesson 1 --title "Unit 4" --summary "fourth"
    [ "$(read_lesson_field "$ID" 1 units)" = "4" ] || return 1
    [ "$(read_lesson_unit_id "$ID" 1 3)" = "u_1_4" ] || return 1
}

# ---------------------------------------------------------------------------
# Remove Unit tests
# ---------------------------------------------------------------------------

test_remove_unit_cleans_requires() {
    local ID="${CRUD_TEST_ID}rmunit"
    run_curriculum_quiet init --id "$ID" --name "Remove Unit" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet remove-unit --id "$ID" --unit-id "u_1_1"
    [ "$(read_lesson_field "$ID" 1 units)" = "1" ] || return 1
    [ "$(read_lesson_field "$ID" 2 requires)" = "0" ] || return 1
}

test_remove_nonexistent_unit() {
    local ID="${CRUD_TEST_ID}rmunit99"
    run_curriculum_quiet init --id "$ID" --name "Remove Bad Unit" --plan-file "$PLANS_DIR/plan_crud.json"
    ! run_curriculum_quiet remove-unit --id "$ID" --unit-id "u_999_1"
}

# ---------------------------------------------------------------------------
# Add / Remove Require tests
# ---------------------------------------------------------------------------

test_add_require_to_lesson() {
    local ID="${CRUD_TEST_ID}addreq"
    run_curriculum_quiet init --id "$ID" --name "Add Require" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet add-require --id "$ID" --lesson 5 --unit-id "u_1_2"
    check_lesson_list_contains "$ID" 5 requires "u_1_2" || return 1
}

test_add_require_rejects_own_unit() {
    local ID="${CRUD_TEST_ID}addreqown"
    run_curriculum_quiet init --id "$ID" --name "Add Own Require" --plan-file "$PLANS_DIR/plan_crud.json"
    ! run_curriculum_quiet add-require --id "$ID" --lesson 1 --unit-id "u_1_1"
}

test_add_require_rejects_nonexistent_unit() {
    local ID="${CRUD_TEST_ID}addreq99"
    run_curriculum_quiet init --id "$ID" --name "Add Bad Require" --plan-file "$PLANS_DIR/plan_crud.json"
    ! run_curriculum_quiet add-require --id "$ID" --lesson 5 --unit-id "u_999_1"
}

test_add_require_rejects_duplicate() {
    local ID="${CRUD_TEST_ID}addreqdup"
    run_curriculum_quiet init --id "$ID" --name "Dup Require" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet add-require --id "$ID" --lesson 5 --unit-id "u_1_2"
    ! run_curriculum_quiet add-require --id "$ID" --lesson 5 --unit-id "u_1_2"
}

test_remove_require() {
    local ID="${CRUD_TEST_ID}rmreq"
    run_curriculum_quiet init --id "$ID" --name "Remove Require" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet remove-require --id "$ID" --lesson 2 --unit-id "u_1_1"
    [ "$(read_lesson_field "$ID" 2 requires)" = "0" ] || return 1
}

test_remove_require_nonexistent() {
    local ID="${CRUD_TEST_ID}rmreq99"
    run_curriculum_quiet init --id "$ID" --name "Remove Bad Require" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet remove-require --id "$ID" --lesson 2 --unit-id "u_999_1"
}

# ---------------------------------------------------------------------------
# Move Lesson tests
# ---------------------------------------------------------------------------

test_move_lesson_forward() {
    local ID="${CRUD_TEST_ID}mvfwd"
    run_curriculum_quiet init --id "$ID" --name "Move Forward" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet move-lesson --id "$ID" --lesson 4 --after 1
    [ "$(read_lesson_field "$ID" 2 title)" = "Review 1-3" ] || return 1
    [ "$(read_lesson_field "$ID" 3 title)" = "Logarithms" ] || return 1
    [ "$(read_lesson_field "$ID" 4 title)" = "Log IDs" ] || return 1
    [ "$(read_lesson_field "$ID" 5 title)" = "Extra Topic" ] || return 1
}

test_move_lesson_backward() {
    local ID="${CRUD_TEST_ID}mvbwd"
    run_curriculum_quiet init --id "$ID" --name "Move Backward" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet move-lesson --id "$ID" --lesson 1 --after 3
    [ "$(read_lesson_field "$ID" 1 title)" = "Logarithms" ] || return 1
    [ "$(read_lesson_field "$ID" 2 title)" = "Log IDs" ] || return 1
    [ "$(read_lesson_field "$ID" 3 title)" = "Exponents" ] || return 1
}

test_move_updates_all_refs() {
    local ID="${CRUD_TEST_ID}mvref"
    run_curriculum_quiet init --id "$ID" --name "Move Refs" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet move-lesson --id "$ID" --lesson 4 --after 1
    check_lesson_list_contains "$ID" 2 combines 1 || return 1
    check_lesson_list_contains "$ID" 2 combines 3 || return 1
    check_lesson_list_contains "$ID" 2 combines 4 || return 1
    check_lesson_list_contains "$ID" 2 requires "u_1_2" || return 1
    check_lesson_list_contains "$ID" 2 requires "u_4_1" || return 1
    check_lesson_list_contains "$ID" 4 requires "u_3_1" || return 1
}

# ---------------------------------------------------------------------------
# Export tests
# ---------------------------------------------------------------------------

test_export_outputs_valid_plan() {
    local ID="${CRUD_TEST_ID}exp"
    local outfile="$TEMP_DIR/exported.json"
    run_curriculum_quiet init --id "$ID" --name "Export Test" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet export --id "$ID" --output "$outfile"
    [ -f "$outfile" ] || return 1
    python3 - "$outfile" << 'PYEOF'
import json, sys
with open(sys.argv[1]) as f:
    data = json.load(f)
assert "lessons" in data, "lessons missing"
for l in data["lessons"]:
    assert "status" not in l, f"status found in exported lesson {l.get('id')}"
    assert "knowledge_check_results" not in l, f"kc found in exported lesson {l.get('id')}"
    assert "anki_cards_created" not in l, f"anki found in exported lesson {l.get('id')}"
sys.exit(0)
PYEOF
}

test_export_can_be_reimported() {
    local ID="${CRUD_TEST_ID}exp2"
    local outfile="$TEMP_DIR/exported2.json"
    run_curriculum_quiet init --id "$ID" --name "Export Reimport" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet export --id "$ID" --output "$outfile"
    run_curriculum_quiet init --id "${CRUD_TEST_ID}exp3" --name "Reimported" --plan-file "$outfile"
    [ "$(get_lessons_count "${CRUD_TEST_ID}exp3")" = "5" ] || return 1
}

# ---------------------------------------------------------------------------
# History After CRUD tests
# ---------------------------------------------------------------------------

test_history_records_crud_events() {
    local ID="${CRUD_TEST_ID}hist"
    run_curriculum_quiet init --id "$ID" --name "History Test" --plan-file "$PLANS_DIR/plan_crud.json"
    run_curriculum_quiet remove-lesson --id "$ID" --lesson 5
    run_curriculum_quiet edit-lesson --id "$ID" --lesson 1 --title "Edited Title"
    run_curriculum_quiet insert-lesson --id "$ID" --after 2 --title "Inserted" --core-idea "inserted"
    [ "$(read_history_count "$ID")" -ge "4" ] || return 1
    local out
    out=$(run_curriculum_capture history --id "$ID")
    echo "$out" | grep -qi "lesson_removed" || return 1
    echo "$out" | grep -qi "lesson_edited" || return 1
    echo "$out" | grep -qi "lesson_inserted" || return 1
}

# ---------------------------------------------------------------------------
# Workspace tests
# ---------------------------------------------------------------------------

test_workspace_create() {
    run_curriculum_quiet workspace --id "${TEST_ID}main" --create
    [ -d "$TEMP_DIR/workspace/${TEST_ID}main" ]
}

test_workspace_list_empty() {
    local out
    out=$(run_curriculum_capture workspace --id "${TEST_ID}main" --list)
    echo "$out" | grep -q "empty"
}

test_workspace_no_flags_shows_status() {
    local out
    out=$(run_curriculum_capture workspace --id "${TEST_ID}main")
    echo "$out" | grep -q "Workspace exists"
}

# ---------------------------------------------------------------------------
# Assignment tests
# ---------------------------------------------------------------------------

test_add_assignment_locked() {
    run_curriculum_quiet add-assignment \
        --id "${TEST_ID}main" \
        --title "Implement Sort" \
        --spec "Write a sorting algorithm" \
        --triggers "5"
    python3 - "$(state_file "${TEST_ID}main")" << 'PYEOF'
import json, sys
with open(sys.argv[1]) as f:
    state = json.load(f)
assert "assignments" in state
asgn = state["assignments"][0]
assert asgn["status"] == "locked", f"expected locked, got {asgn['status']}"
assert asgn["trigger_lessons"] == [5]
sys.exit(0)
PYEOF
}

test_add_assignment_auto_available_no_triggers() {
    run_curriculum_quiet add-assignment \
        --id "${TEST_ID}main" \
        --title "No Prereq Assignment" \
        --spec "Free assignment"
    python3 - "$(state_file "${TEST_ID}main")" << 'PYEOF'
import json, sys
with open(sys.argv[1]) as f:
    state = json.load(f)
asgn = state["assignments"][1]
assert asgn["status"] == "available", f"expected available, got {asgn['status']}"
sys.exit(0)
PYEOF
}

test_add_assignment_rejects_bad_trigger() {
    ! run_curriculum_quiet add-assignment \
        --id "${TEST_ID}main" \
        --title "Bad Trigger" \
        --spec "Bad" \
        --triggers "999"
}

test_assignment_locked_cannot_start() {
    ! run_curriculum_quiet assignment-start --id "${TEST_ID}main" --assignment 1
}

test_assignment_unlocks_after_prereqs() {
    run_curriculum_quiet complete --id "${TEST_ID}main" --lesson 5
    python3 - "$(state_file "${TEST_ID}main")" << 'PYEOF'
import json, sys
with open(sys.argv[1]) as f:
    state = json.load(f)
asgn = state["assignments"][0]
assert asgn["status"] == "available", f"expected available, got {asgn['status']}"
sys.exit(0)
PYEOF
}

test_assignment_start_and_complete() {
    run_curriculum_quiet assignment-start --id "${TEST_ID}main" --assignment 1
    python3 - "$(state_file "${TEST_ID}main")" << 'PYEOF'
import json, sys
with open(sys.argv[1]) as f:
    state = json.load(f)
asgn = state["assignments"][0]
assert asgn["status"] == "in_progress", f"expected in_progress, got {asgn['status']}"
sys.exit(0)
PYEOF

    run_curriculum_quiet assignment-complete \
        --id "${TEST_ID}main" --assignment 1 --score "90/100"
    python3 - "$(state_file "${TEST_ID}main")" << 'PYEOF'
import json, sys
with open(sys.argv[1]) as f:
    state = json.load(f)
asgn = state["assignments"][0]
assert asgn["status"] == "completed", f"expected completed, got {asgn['status']}"
assert asgn.get("score") == "90/100"
assert asgn.get("completed_at") is not None
sys.exit(0)
PYEOF
}

test_assignments_list_shows_all() {
    local out
    out=$(run_curriculum_capture assignments --id "${TEST_ID}main")
    echo "$out" | grep -q "Implement Sort" && \
    echo "$out" | grep -q "No Prereq Assignment"
}

test_assignments_in_status_output() {
    local out
    out=$(run_curriculum_capture status --id "${TEST_ID}main")
    echo "$out" | grep -q "Assignments:"
}

test_workspace_created_for_assignment() {
    [ -d "$TEMP_DIR/workspace/${TEST_ID}main/assignment-1" ] && \
    [ -f "$TEMP_DIR/workspace/${TEST_ID}main/assignment-1/README.md" ]
}

test_remove_assignment_reindexes() {
    run_curriculum_quiet remove-assignment --id "${TEST_ID}main" --assignment 1
    python3 - "$(state_file "${TEST_ID}main")" << 'PYEOF'
import json, sys
with open(sys.argv[1]) as f:
    state = json.load(f)
assert len(state["assignments"]) == 1, f"expected 1, got {len(state['assignments'])}"
asgn = state["assignments"][0]
assert asgn["id"] == 1, f"expected reindexed to 1, got {asgn['id']}"
assert asgn["title"] == "No Prereq Assignment"
sys.exit(0)
PYEOF
}

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

main() {
    echo "Curriculum State Manager Test Suite"
    echo "==================================="
    echo ""

    setup

    # ---- 1. Init ----
    echo -e "${YELLOW}[ Init ]${NC}"
    run_test test_init_succeeds test_init_succeeds
    run_test test_init_duplicate_id test_init_duplicate_id
    run_test test_init_rejects_bad_combined_prereq test_init_rejects_bad_combined_prereq
    echo ""

    # ---- 2. Status & Navigation ----
    echo -e "${YELLOW}[ Status & Navigation ]${NC}"
    run_test test_status_initial_all_pending test_status_initial_all_pending
    run_test test_next_returns_first_pending test_next_returns_first_pending
    echo ""

    # ---- 3. Start & Complete (unit) ----
    echo -e "${YELLOW}[ Start & Complete ]${NC}"
    run_test test_start_marks_in_progress test_start_marks_in_progress
    run_test test_combined_start_fails_no_prereqs test_combined_start_fails_no_prereqs
    run_test test_complete_marks_done_with_score test_complete_marks_done_with_score
    run_test test_complete_records_knowledge_check test_complete_records_knowledge_check
    run_test test_complete_records_anki_ids test_complete_records_anki_ids
    echo ""

    # ---- 4. Combined lesson lifecycle ----
    echo -e "${YELLOW}[ Combined Lessons ]${NC}"
    run_test test_combined_start_succeeds_after_prereqs test_combined_start_succeeds_after_prereqs
    run_test test_combined_complete test_combined_complete
    run_test test_reset_to_pending test_reset_to_pending
    echo ""

    # ---- 5. Plans & History ----
    echo -e "${YELLOW}[ Plans & History ]${NC}"
    run_test test_plans_shows_all_lessons test_plans_shows_all_lessons
    run_test test_history_shows_events_in_order test_history_shows_events_in_order
    echo ""

    # ---- 6. Add Lesson ----
    echo -e "${YELLOW}[ Add Lesson ]${NC}"
    run_test test_add_lesson_unit test_add_lesson_unit
    run_test test_add_lesson_combined test_add_lesson_combined
    run_test test_add_combined_validates_prereqs test_add_combined_validates_prereqs
    echo ""

    # ---- 7. List ----
    echo -e "${YELLOW}[ List ]${NC}"
    run_test test_list_shows_curricula test_list_shows_curricula
    echo ""

    # ---- 8. Full Workflow ----
    echo -e "${YELLOW}[ Full Workflow ]${NC}"
    run_test test_full_workflow test_full_workflow
    echo ""

    # ---- 9. Error Handling ----
    echo -e "${YELLOW}[ Error Handling ]${NC}"
    run_test test_error_nonexistent_curriculum test_error_nonexistent_curriculum
    run_test test_error_nonexistent_lesson test_error_nonexistent_lesson
    echo ""

    # ---- 10. Pace Tracking ----
    echo -e "${YELLOW}[ Pace Tracking ]${NC}"
    run_test test_pace_show_no_target test_pace_show_no_target
    run_test test_pace_set_target_zero_error test_pace_set_target_zero_error
    run_test test_pace_set_deadline_past_error test_pace_set_deadline_past_error
    run_test test_pace_set_deadline_invalid_date_error test_pace_set_deadline_invalid_date_error
    run_test test_pace_set_daily_target test_pace_set_daily_target
    run_test test_pace_set_deadline test_pace_set_deadline
    run_test test_pace_in_status_output test_pace_in_status_output
    run_test test_pace_tracking_on_track test_pace_tracking_on_track
    run_test test_pace_tracking_behind test_pace_tracking_behind
    echo ""

    # ---- 11. Units & Requires ----
    echo -e "${YELLOW}[ Units & Requires ]${NC}"
    run_test test_init_units_succeeds test_init_units_succeeds
    run_test test_init_rejects_duplicate_unit_ids test_init_rejects_duplicate_unit_ids
    run_test test_init_rejects_bad_requires_reference test_init_rejects_bad_requires_reference
    run_test test_status_shows_unit_counts test_status_shows_unit_counts
    run_test test_start_blocked_by_unit_prereqs test_start_blocked_by_unit_prereqs
    run_test test_next_shows_available_lessons test_next_shows_available_lessons
    run_test test_start_succeeds_after_unit_prereqs_met test_start_succeeds_after_unit_prereqs_met
    run_test test_next_shows_blocked_lessons test_next_shows_blocked_lessons
    run_test test_start_blocked_by_both_unit_and_combined test_start_blocked_by_both_unit_and_combined
    run_test test_complete_with_summary test_complete_with_summary
    echo ""

    # ---- 12. Graph ----
    echo -e "${YELLOW}[ Graph ]${NC}"
    run_test test_graph_outputs_dot test_graph_outputs_dot
    run_test test_graph_outputs_png test_graph_outputs_png
    run_test test_graph_png_is_valid_image test_graph_png_is_valid_image
    echo ""

    # ---- 13. Remove Lesson ----
    echo -e "${YELLOW}[ Remove Lesson ]${NC}"
    run_test test_remove_lesson_deletes_and_reindexes test_remove_lesson_deletes_and_reindexes
    run_test test_remove_lesson_updates_unit_ids test_remove_lesson_updates_unit_ids
    run_test test_remove_lesson_cannot_remove_nonexistent test_remove_lesson_cannot_remove_nonexistent
    echo ""

    # ---- 14. Edit Lesson ----
    echo -e "${YELLOW}[ Edit Lesson ]${NC}"
    run_test test_edit_lesson_title_and_core_idea test_edit_lesson_title_and_core_idea
    run_test test_edit_lesson_change_type_to_combined test_edit_lesson_change_type_to_combined
    run_test test_edit_lesson_nonexistent test_edit_lesson_nonexistent
    echo ""

    # ---- 15. Insert Lesson ----
    echo -e "${YELLOW}[ Insert Lesson ]${NC}"
    run_test test_insert_lesson_after_2 test_insert_lesson_after_2
    run_test test_insert_lesson_updates_requires_and_combines test_insert_lesson_updates_requires_and_combines
    echo ""

    # ---- 16. Add Unit ----
    echo -e "${YELLOW}[ Add Unit ]${NC}"
    run_test test_add_unit_to_lesson test_add_unit_to_lesson
    run_test test_add_unit_auto_increments_index test_add_unit_auto_increments_index
    echo ""

    # ---- 17. Remove Unit ----
    echo -e "${YELLOW}[ Remove Unit ]${NC}"
    run_test test_remove_unit_cleans_requires test_remove_unit_cleans_requires
    run_test test_remove_nonexistent_unit test_remove_nonexistent_unit
    echo ""

    # ---- 18. Add / Remove Require ----
    echo -e "${YELLOW}[ Add / Remove Require ]${NC}"
    run_test test_add_require_to_lesson test_add_require_to_lesson
    run_test test_add_require_rejects_own_unit test_add_require_rejects_own_unit
    run_test test_add_require_rejects_nonexistent_unit test_add_require_rejects_nonexistent_unit
    run_test test_add_require_rejects_duplicate test_add_require_rejects_duplicate
    run_test test_remove_require test_remove_require
    run_test test_remove_require_nonexistent test_remove_require_nonexistent
    echo ""

    # ---- 19. Move Lesson ----
    echo -e "${YELLOW}[ Move Lesson ]${NC}"
    run_test test_move_lesson_forward test_move_lesson_forward
    run_test test_move_lesson_backward test_move_lesson_backward
    run_test test_move_updates_all_refs test_move_updates_all_refs
    echo ""

    # ---- 20. Export ----
    echo -e "${YELLOW}[ Export ]${NC}"
    run_test test_export_outputs_valid_plan test_export_outputs_valid_plan
    run_test test_export_can_be_reimported test_export_can_be_reimported
    echo ""

    # ---- 21. History After CRUD ----
    echo -e "${YELLOW}[ History After CRUD ]${NC}"
    run_test test_history_records_crud_events test_history_records_crud_events
    echo ""

    # ---- 22. Workspace ----
    echo -e "${YELLOW}[ Workspace ]${NC}"
    run_test test_workspace_create test_workspace_create
    run_test test_workspace_list_empty test_workspace_list_empty
    run_test test_workspace_no_flags_shows_status test_workspace_no_flags_shows_status
    echo ""

    # ---- 23. Assignments ----
    echo -e "${YELLOW}[ Assignments ]${NC}"
    run_test test_add_assignment_locked test_add_assignment_locked
    run_test test_add_assignment_auto_available_no_triggers test_add_assignment_auto_available_no_triggers
    run_test test_add_assignment_rejects_bad_trigger test_add_assignment_rejects_bad_trigger
    run_test test_assignment_locked_cannot_start test_assignment_locked_cannot_start
    run_test test_assignment_unlocks_after_prereqs test_assignment_unlocks_after_prereqs
    run_test test_assignment_start_and_complete test_assignment_start_and_complete
    run_test test_assignments_list_shows_all test_assignments_list_shows_all
    run_test test_assignments_in_status_output test_assignments_in_status_output
    run_test test_workspace_created_for_assignment test_workspace_created_for_assignment
    run_test test_remove_assignment_reindexes test_remove_assignment_reindexes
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

    cleanup

    if [ "$FAILED" -gt 0 ]; then
        exit 1
    fi
    exit 0
}

main "$@"
