#!/usr/bin/env python3
"""Curriculum state manager for the educational-loop skill.

Stores persistent curriculum state as JSON files in the state/ directory.
Supports bottom-up planned curricula with full audit-log history.
"""

import argparse
import json
import math
import os
import re
import subprocess
import sys
import tempfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

STATE_DIR = Path(__file__).resolve().parent
WORKSPACE_ROOT = Path.cwd() / "workspace"


def _state_path(curriculum_id: str) -> Path:
    clean = str(curriculum_id).strip().lower().replace(" ", "_")
    return STATE_DIR / f"{clean}.json"


def _practice_path(curriculum_id: str) -> Path:
    clean = str(curriculum_id).strip().lower().replace(" ", "_")
    return STATE_DIR / f"{clean}.practice.json"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _read_state(curriculum_id: str) -> dict:
    path = _state_path(curriculum_id)
    if not path.exists():
        print(f"Error: curriculum '{curriculum_id}' not found at {path}", file=sys.stderr)
        sys.exit(1)
    with open(path) as f:
        return json.load(f)


def _write_state(curriculum_id: str, data: dict) -> None:
    data["updated_at"] = _now()
    path = _state_path(curriculum_id)
    with open(path, "w") as f:
        json.dump(data, f, indent=2)
        f.write("\n")


def _read_practice(curriculum_id: str) -> dict | None:
    path = _practice_path(curriculum_id)
    if not path.exists():
        return None
    with open(path) as f:
        return json.load(f)


def _write_practice(curriculum_id: str, data: dict) -> None:
    path = _practice_path(curriculum_id)
    with open(path, "w") as f:
        json.dump(data, f, indent=2)
        f.write("\n")


def _module_mastery_threshold(curriculum_id: str, module_id: str) -> int:
    """Read masteryThreshold from practice/<curriculum-id>/modules.json.

    Falls back to the default of 3 if the modules.json (or the module entry)
    is not found.
    """
    default = 3
    modules_path = STATE_DIR.parent / "practice" / str(curriculum_id).strip().lower().replace(" ", "_") / "modules.json"
    if not modules_path.exists():
        return default
    try:
        with open(modules_path) as f:
            modules = json.load(f)
    except (OSError, json.JSONDecodeError):
        return default
    for module in modules.get("modules", []):
        if module.get("id") == module_id:
            threshold = module.get("masteryThreshold")
            if isinstance(threshold, int) and threshold > 0:
                return threshold
    return default


def _format_combines(combines_ids: list) -> str:
    if not combines_ids:
        return ""
    sorted_ids = sorted(combines_ids)
    if len(sorted_ids) == 1:
        return f"(combines {sorted_ids[0]})"
    is_contiguous = all(
        sorted_ids[i] == sorted_ids[0] + i for i in range(len(sorted_ids))
    )
    if is_contiguous:
        return f"(combines {sorted_ids[0]}-{sorted_ids[-1]})"
    return "(combines {})".format(", ".join(str(i) for i in sorted_ids))


def _format_combines_range(combines_ids: list) -> str:
    if not combines_ids:
        return ""
    sorted_ids = sorted(combines_ids)
    if len(sorted_ids) == 1:
        return f"lessons {sorted_ids[0]}"
    is_contiguous = all(
        sorted_ids[i] == sorted_ids[0] + i for i in range(len(sorted_ids))
    )
    if is_contiguous:
        return f"lessons {sorted_ids[0]}-{sorted_ids[-1]}"
    return "lessons {}".format(", ".join(str(i) for i in sorted_ids))


def _find_lesson(state: dict, lesson_id: int) -> dict:
    for lesson in state["lessons"]:
        if lesson["id"] == lesson_id:
            return lesson
    print(
        f"Error: Lesson {lesson_id} not found in curriculum '{state['id']}'",
        file=sys.stderr,
    )
    sys.exit(1)


def _find_lesson_safe(state: dict, lesson_id: int) -> dict:
    for lesson in state["lessons"]:
        if lesson["id"] == lesson_id:
            return lesson
    return None


def _find_unit_owner(state: dict, unit_id: str) -> dict | None:
    for lesson in state["lessons"]:
        for unit in lesson.get("units", []):
            if unit["id"] == unit_id:
                return lesson
    return None


def _reindex_lessons(state: dict, start_from_id: int) -> None:
    """Renumber lesson IDs, unit IDs, and all references starting from start_from_id.

    Processes lessons in array order to preserve positional sequence even
    when IDs are temporarily out of order (e.g. after insert or move).
    Updates lesson IDs, unit IDs (u_{old}_{idx} -> u_{new}_{idx}),
    requires arrays, combines arrays, and history lesson_id references.
    """
    lessons = state["lessons"]

    old_to_new = {}
    next_id = start_from_id
    for lesson in lessons:
        if lesson["id"] >= start_from_id:
            old_to_new[lesson["id"]] = next_id
            next_id += 1

    if not old_to_new:
        return

    for lesson in lessons:
        old_id = lesson["id"]
        if old_id in old_to_new:
            lesson["id"] = old_to_new[old_id]

    for lesson in lessons:
        for unit in lesson.get("units", []):
            uid = unit["id"]
            prefix, rest = uid.split("_", 1)
            parts = rest.split("_", 1)
            if len(parts) == 2:
                try:
                    old_lid = int(parts[0])
                    if old_lid in old_to_new:
                        new_lid = old_to_new[old_lid]
                        unit["id"] = f"u_{new_lid}_{parts[1]}"
                except ValueError:
                    pass

    for lesson in lessons:
        requires = lesson.get("requires", [])
        if not requires:
            continue
        new_reqs = []
        for req_id in requires:
            prefix, rest = req_id.split("_", 1)
            parts = rest.split("_", 1)
            if len(parts) == 2:
                try:
                    old_lid = int(parts[0])
                    if old_lid in old_to_new:
                        new_reqs.append(f"u_{old_to_new[old_lid]}_{parts[1]}")
                        continue
                except ValueError:
                    pass
            new_reqs.append(req_id)
        lesson["requires"] = new_reqs

    for lesson in lessons:
        if lesson.get("type") == "combined":
            combines = lesson.get("combines", [])
            new_combines = [old_to_new.get(c, c) for c in combines]
            lesson["combines"] = new_combines

    for entry in state.get("history", []):
        lid = entry.get("lesson_id")
        if lid is not None and lid in old_to_new:
            entry["lesson_id"] = old_to_new[lid]


def _next_unit_index(lesson: dict) -> int:
    units = lesson.get("units", [])
    max_idx = 0
    for unit in units:
        parts = unit["id"].rsplit("_", 1)
        if len(parts) == 2:
            try:
                idx = int(parts[1])
                if idx > max_idx:
                    max_idx = idx
            except ValueError:
                pass
    return max_idx + 1


def _validate_unit_exists(state: dict, unit_id: str) -> dict | None:
    return _find_unit_owner(state, unit_id)


def _check_prerequisites(state: dict, lesson: dict):
    """Check both unit-level and combined-lesson prerequisites.

    Returns (ok, missing) where ok is True if all prereqs are met,
    and missing is a list of human-readable strings describing what's missing.
    """
    missing = []

    requires = lesson.get("requires", [])
    for unit_id in requires:
        owner = _find_unit_owner(state, unit_id)
        if owner is None:
            missing.append(f"Unit {unit_id} (not found in any lesson)")
        elif owner["status"] != "completed":
            missing.append(f"Lesson {owner['id']} ({owner['title']})")

    if lesson.get("type") == "combined":
        combines = lesson.get("combines", [])
        for cid in combines:
            prereq = _find_lesson(state, cid)
            if prereq and prereq["status"] != "completed":
                missing.append(f"Lesson {cid} ({prereq['title']})")

    return (len(missing) == 0, missing)


def _get_module_boundaries(lessons: list) -> list:
    """Return list of (start_idx, end_idx, module_name) tuples."""
    combined_indices = [i for i, l in enumerate(lessons) if l.get("type") == "combined"]

    if combined_indices:
        boundaries = []
        start = 0
        for mod_num, end in enumerate(combined_indices):
            boundaries.append((start, end, f"Module {mod_num}"))
            start = end + 1
        if start < len(lessons):
            boundaries.append((start, len(lessons) - 1, f"Module {len(combined_indices)}"))
        return boundaries

    ranges = [
        (1, 21, "Module 0"), (22, 44, "Module 1"), (45, 66, "Module 2"),
        (67, 86, "Module 3"), (87, 101, "Module 4"), (102, 113, "Module 5"),
        (114, 128, "Module 6"),
    ]
    boundaries = []
    for lo, hi, name in ranges:
        indices = [i for i, l in enumerate(lessons) if lo <= l["id"] <= hi]
        if indices:
            boundaries.append((min(indices), max(indices), name))
    return boundaries


# ── Commands ──────────────────────────────────────────────────────────────


def cmd_init(args):
    path = _state_path(args.id)
    if path.exists():
        print(f"Error: curriculum '{args.id}' already exists at {path}", file=sys.stderr)
        sys.exit(1)

    plan_path = Path(args.plan_file)
    if not plan_path.exists():
        print(f"Error: plan file not found: {plan_path}", file=sys.stderr)
        sys.exit(1)

    with open(plan_path) as f:
        plan = json.load(f)

    lessons = plan.get("lessons", [])
    if not lessons:
        print("Error: plan file must contain a 'lessons' array", file=sys.stderr)
        sys.exit(1)

    for i, lesson in enumerate(lessons):
        if "id" not in lesson:
            lesson["id"] = i + 1
        lesson.setdefault("status", "pending")
        lesson.setdefault("anki_cards_created", [])
        lesson.setdefault("knowledge_check_results", [])
        lesson.setdefault("units", [])
        lesson.setdefault("requires", [])

        lt = lesson.get("type")
        if lt == "combined":
            lesson["type"] = "combined"
        else:
            lesson["type"] = "unit"

    all_unit_ids = set()
    for lesson in lessons:
        for unit in lesson.get("units", []):
            uid = unit["id"]
            if uid in all_unit_ids:
                print(
                    f"Error: duplicate unit ID '{uid}' found in multiple lessons",
                    file=sys.stderr,
                )
                sys.exit(1)
            all_unit_ids.add(uid)

    for lesson in lessons:
        for req_id in lesson.get("requires", []):
            if req_id not in all_unit_ids:
                print(
                    f"Error: required unit '{req_id}' (in lesson {lesson['id']}) "
                    f"does not exist in any lesson's units",
                    file=sys.stderr,
                )
                sys.exit(1)

    for i, lesson in enumerate(lessons):
        if lesson["type"] == "combined":
            combines = lesson.get("combines", [])
            if not combines:
                print(
                    f"Error: combined lesson {lesson['id']} has no 'combines' field",
                    file=sys.stderr,
                )
                sys.exit(1)
            previous_ids = {l["id"] for l in lessons[:i]}
            for cid in combines:
                if cid not in previous_ids:
                    print(
                        f"Error: combined lesson {lesson['id']} references prerequisite "
                        f"{cid} which does not appear earlier in the plan",
                        file=sys.stderr,
                    )
                    sys.exit(1)

    now = _now()
    state = {
        "id": args.id,
        "name": args.name,
        "created_at": now,
        "updated_at": now,
        "lessons": lessons,
        "pace": None,
        "history": [
            {
                "timestamp": now,
                "action": "curriculum_created",
                "lesson_count": len(lessons),
            }
        ],
    }

    path.parent.mkdir(parents=True, exist_ok=True)
    _write_state(args.id, state)
    print(f"Created curriculum '{args.name}' ({args.id}) with {len(lessons)} lessons.")
    print(f"State file: {path}")


def _calculate_pace_stats(state: dict) -> dict | None:
    pace = state.get("pace")
    if not pace:
        return None

    lessons = state["lessons"]
    total = len(lessons)
    completed = sum(1 for l in lessons if l["status"] == "completed")
    remaining = total - completed

    created_at = state["created_at"]
    start_date = date.fromisoformat(created_at[:10])
    today = date.today()
    days_elapsed = (today - start_date).days
    if days_elapsed < 1:
        days_elapsed = 1

    target = pace["target"]
    required = math.ceil(days_elapsed * target)

    actual_rate = completed / days_elapsed if days_elapsed > 0 else 0.0

    if remaining == 0:
        status = "on_track"
    elif required == 0:
        status = "on_track"
    elif actual_rate <= 0:
        status = "behind"
    elif completed >= required * 1.2:
        status = "ahead"
    elif completed >= required:
        status = "on_track"
    else:
        status = "behind"

    if status == "behind":
        diff = required - completed
    elif status == "ahead":
        diff = completed - required
    else:
        diff = 0

    if remaining == 0:
        projected_finish = "Already complete"
    elif actual_rate > 0:
        days_needed = math.ceil(remaining / actual_rate)
        finish_date = today + timedelta(days=days_needed)
        projected_finish = finish_date.strftime("%b %d, %Y")
    else:
        projected_finish = "N/A"

    return {
        "total": total,
        "completed": completed,
        "remaining": remaining,
        "days_elapsed": days_elapsed,
        "target": target,
        "required": required,
        "actual_rate": actual_rate,
        "status": status,
        "diff": diff,
        "projected_finish": projected_finish,
    }


def _target_display(target: float) -> str:
    if target == int(target):
        return f"{int(target)}/day"
    return f"{target:.1f}/day"


def cmd_status(args):
    state = _read_state(args.id)
    lessons = state["lessons"]
    total = len(lessons)
    completed = sum(1 for l in lessons if l["status"] == "completed")
    in_progress = sum(1 for l in lessons if l["status"] == "in_progress")

    print(f"Curriculum: {state['name']} ({state['id']})")
    print(f"Progress: {completed}/{total} complete ({completed * 100 // total}%)")
    print(f"Updated: {state['updated_at']}")
    print()

    for lesson in lessons:
        if lesson.get("type") == "combined":
            marker = "[C]"
        else:
            marker = {"completed": "[x]", "in_progress": "[>]", "pending": "[ ]"}[lesson["status"]]
        extra = ""
        if lesson.get("completed_at"):
            extra = f" — finished {lesson['completed_at']}"
        combines_str = ""
        if lesson.get("type") == "combined" and lesson.get("combines"):
            combines_str = f" {_format_combines(lesson['combines'])}"
        units_str = ""
        if lesson.get("units"):
            units_str = f" ({len(lesson['units'])} units)"
        print(f"  {marker} Lesson {lesson['id']}: {lesson['title']}{combines_str}{units_str}{extra}")

    if in_progress == 0 and completed < total:
        pending = [l for l in lessons if l["status"] == "pending"]
        if pending:
            print(f"\nNext: Lesson {pending[0]['id']} — {pending[0]['title']}")
            if pending[0].get("type") == "combined" and pending[0].get("combines"):
                print(f"Type: combined (review of {_format_combines_range(pending[0]['combines'])})")
    elif in_progress > 0:
        active = [l for l in lessons if l["status"] == "in_progress"]
        print(f"\nActive: Lesson {active[0]['id']} — {active[0]['title']}")
        if active[0].get("type") == "combined" and active[0].get("combines"):
            print(f"Type: combined (review of {_format_combines_range(active[0]['combines'])})")

    pace = state.get("pace")
    if pace:
        stats = _calculate_pace_stats(state)
        if stats:
            icons = {"on_track": "✓", "ahead": "▼", "behind": "▲"}
            labels = {"on_track": "On track", "ahead": "Ahead", "behind": "Behind"}
            icon = icons[stats["status"]]
            label = labels[stats["status"]]
            target_str = _target_display(stats["target"])
            print(
                f"\nPace: {icon} {label} — {stats['completed']}/{stats['required']} required. "
                f"Target: {target_str}. Projected finish: {stats['projected_finish']}."
            )

    assignments = state.get("assignments", [])
    if assignments:
        asgn_total = len(assignments)
        asgn_completed = sum(1 for a in assignments if a["status"] == "completed")
        asgn_locked = sum(1 for a in assignments if a["status"] == "locked")
        asgn_available = sum(1 for a in assignments if a["status"] == "available")
        asgn_in_progress = sum(1 for a in assignments if a["status"] == "in_progress")
        unlocked_count = asgn_available + asgn_in_progress
        print(
            f"\nAssignments: {asgn_completed}/{asgn_total} completed "
            f"({asgn_locked} locked, {unlocked_count} open)"
        )


def cmd_history(args):
    state = _read_state(args.id)
    print(f"History for: {state['name']} ({state['id']})")
    print()

    max_action = 0
    for entry in state["history"]:
        max_action = max(max_action, len(entry["action"]))

    for entry in state.get("history", []):
        ts = entry["timestamp"]
        action = entry["action"].ljust(max_action)
        lesson_id = entry.get("lesson_id")
        lesson_type = None
        if lesson_id is not None:
            lesson = _find_lesson_safe(state, lesson_id)
            if lesson:
                lesson_type = lesson.get("type")
        detail = _format_history_detail(entry, lesson_type)
        print(f"  {ts}  {action}  {detail}")

    print(f"\n{len(state['history'])} events total.")


def _format_history_detail(entry: dict, lesson_type: str = None) -> str:
    action = entry["action"]
    if action == "curriculum_created":
        return f"created with {entry.get('lesson_count', '?')} lessons"
    lesson_id = entry.get("lesson_id", "?")
    type_suffix = " (combined)" if lesson_type == "combined" else ""
    if action == "lesson_started":
        return f"Lesson {lesson_id}{type_suffix}"
    if action == "lesson_completed":
        parts = [f"Lesson {lesson_id}{type_suffix}"]
        if entry.get("score"):
            parts.append(f"score={entry['score']}")
        if entry.get("anki_ids"):
            parts.append(f"anki={entry['anki_ids']}")
        return ", ".join(parts)
    if action == "lesson_reset":
        return f"Lesson {lesson_id} → pending{type_suffix}"
    if action == "lesson_added":
        title = entry.get("title", "")
        return f"Lesson {lesson_id}: {title}{type_suffix}"
    if action == "lesson_removed":
        title = entry.get("title", "")
        return f"Lesson {lesson_id}: {title}"
    if action == "lesson_edited":
        fields = entry.get("fields", [])
        return f"Lesson {lesson_id}: updated {', '.join(fields)}"
    if action == "lesson_inserted":
        title = entry.get("title", "")
        after = entry.get("after", "?")
        return f"Lesson {lesson_id}: {title} (after {after})"
    if action == "lesson_moved":
        after = entry.get("after", "?")
        return f"Lesson {lesson_id} moved after {after}"
    if action == "unit_added":
        uid = entry.get("unit_id", "?")
        title = entry.get("title", "")
        return f"Lesson {lesson_id}: +{uid} ({title})"
    if action == "unit_removed":
        uid = entry.get("unit_id", "?")
        return f"Lesson {lesson_id}: -{uid}"
    if action == "require_added":
        uid = entry.get("unit_id", "?")
        return f"Lesson {lesson_id}: requires +{uid}"
    if action == "require_removed":
        uid = entry.get("unit_id", "?")
        return f"Lesson {lesson_id}: requires -{uid}"
    return ""


def cmd_plans(args):
    state = _read_state(args.id)
    print(f"Curriculum plan: {state['name']} ({state['id']})")
    print()

    max_id = 0
    for lesson in state["lessons"]:
        max_id = max(max_id, len(str(lesson["id"])))

    for lesson in state["lessons"]:
        if lesson.get("type") == "combined":
            marker = "[C]"
        else:
            marker = {"completed": "[x]", "in_progress": "[>]", "pending": "[ ]"}[lesson["status"]]
        extra = ""
        if lesson.get("type") == "combined" and lesson.get("combines"):
            extra = f" {_format_combines(lesson['combines'])}"
        print(f"  {marker} Lesson {lesson['id']}: {lesson['title']}{extra}")
        if lesson.get("core_idea"):
            indent = " " * (max_id + 4)
            print(f"{indent}{lesson['core_idea']}")


def cmd_next(args):
    state = _read_state(args.id)
    in_progress = [l for l in state["lessons"] if l["status"] == "in_progress"]
    if in_progress:
        lesson = in_progress[0]
        print(f"Currently active: Lesson {lesson['id']} — {lesson['title']}")
        print(f"Core idea: {lesson.get('core_idea', 'N/A')}")
        if lesson.get("type") == "combined" and lesson.get("combines"):
            print(f"Type: combined (review of {_format_combines_range(lesson['combines'])})")
        return

    pending = [l for l in state["lessons"] if l["status"] == "pending"]
    if not pending:
        print("All lessons complete! No pending lessons.")
        return

    lesson = pending[0]
    ok, missing = _check_prerequisites(state, lesson)

    if ok:
        print(f"Next lesson: Lesson {lesson['id']} — {lesson['title']}")
        print(f"Core idea: {lesson.get('core_idea', 'N/A')}")
        if lesson.get("type") == "combined" and lesson.get("combines"):
            print(f"Type: combined (review of {_format_combines_range(lesson['combines'])})")
    else:
        print(f"Next (blocked): Lesson {lesson['id']} — {lesson['title']}")
        print(f"  Missing prerequisites: {', '.join(missing)}")

    available = []
    for l in pending:
        a_ok, _ = _check_prerequisites(state, l)
        if a_ok:
            available.append(l)

    if available:
        print()
        print("Available now (all prerequisites met):")
        for l in available:
            print(f"  Lesson {l['id']}: {l['title']}")


def cmd_start(args):
    state = _read_state(args.id)
    lesson = _find_lesson(state, args.lesson)

    ok, missing = _check_prerequisites(state, lesson)
    if not ok:
        print(
            f"Error: Cannot start Lesson {args.lesson} — "
            f"prerequisite lessons not completed: {', '.join(missing)}",
            file=sys.stderr,
        )
        sys.exit(1)

    if lesson["status"] == "completed":
        print(f"Warning: Lesson {args.lesson} is already completed. Overriding.")

    lesson["status"] = "in_progress"
    lesson.pop("completed_at", None)

    state["history"].append(
        {
            "timestamp": _now(),
            "action": "lesson_started",
            "lesson_id": args.lesson,
        }
    )
    _write_state(args.id, state)
    print(f"Started Lesson {args.lesson}: {lesson['title']}")


def cmd_complete(args):
    state = _read_state(args.id)
    lesson = _find_lesson(state, args.lesson)

    lesson["status"] = "completed"
    lesson["completed_at"] = _now()

    if args.score or args.mistakes:
        result = {"date": _now()}
        if args.score:
            result["score"] = args.score
        if args.mistakes:
            result["mistakes"] = [m.strip() for m in args.mistakes.split(",")]
        lesson.setdefault("knowledge_check_results", []).append(result)

    if args.anki_ids:
        ids = [i.strip() for i in args.anki_ids.split(",")]
        existing = lesson.get("anki_cards_created", [])
        lesson["anki_cards_created"] = existing + ids

    if args.summary:
        lesson["content_summary"] = args.summary

    history_entry = {
        "timestamp": _now(),
        "action": "lesson_completed",
        "lesson_id": args.lesson,
    }
    if args.score:
        history_entry["score"] = args.score
    if args.anki_ids:
        history_entry["anki_ids"] = args.anki_ids
    state["history"].append(history_entry)

    unlocked = _check_unlock_assignments(state)

    _write_state(args.id, state)
    for asgn in unlocked:
        _sync_assignment_front_matter(state, asgn)
    msg = f"Completed Lesson {args.lesson}: {lesson['title']}"
    if args.score:
        msg += f" (score: {args.score})"
    print(msg)


def cmd_reset(args):
    state = _read_state(args.id)
    lesson = _find_lesson(state, args.lesson)

    previous = lesson["status"]
    lesson["status"] = "pending"
    lesson.pop("completed_at", None)

    state["history"].append(
        {
            "timestamp": _now(),
            "action": "lesson_reset",
            "lesson_id": args.lesson,
            "previous_status": previous,
        }
    )
    _write_state(args.id, state)
    print(f"Reset Lesson {args.lesson}: {lesson['title']} (was {previous})")


def cmd_add_lesson(args):
    state = _read_state(args.id)
    next_id = max(l["id"] for l in state["lessons"]) + 1

    lesson_type = args.type or "unit"
    new_lesson = {
        "id": next_id,
        "title": args.title,
        "core_idea": args.core_idea or "",
        "status": "pending",
        "anki_cards_created": [],
        "knowledge_check_results": [],
        "type": lesson_type,
    }

    if lesson_type == "combined":
        if not args.combines:
            print("Error: --combines is required for combined lessons", file=sys.stderr)
            sys.exit(1)
        combine_ids = [int(i.strip()) for i in args.combines.split(",")]
        existing_ids = {l["id"] for l in state["lessons"]}
        for cid in combine_ids:
            if cid not in existing_ids:
                print(
                    f"Error: combined lesson references prerequisite {cid} "
                    f"which does not exist in the plan",
                    file=sys.stderr,
                )
                sys.exit(1)
        new_lesson["combines"] = combine_ids
        if args.integrative_idea:
            new_lesson["integrative_idea"] = args.integrative_idea

    state["lessons"].append(new_lesson)

    state["history"].append(
        {
            "timestamp": _now(),
            "action": "lesson_added",
            "lesson_id": next_id,
            "title": args.title,
        }
    )
    _write_state(args.id, state)
    print(f"Added Lesson {next_id}: {args.title}")


def cmd_remove_lesson(args):
    state = _read_state(args.id)
    lesson = _find_lesson(state, args.lesson)
    N = args.lesson
    title = lesson["title"]

    lesson_unit_ids = {u["id"] for u in lesson.get("units", [])}
    for other in state["lessons"]:
        if other["id"] == N:
            continue
        other_requires = other.get("requires", [])
        new_requires = [r for r in other_requires if r not in lesson_unit_ids]
        if new_requires != other_requires:
            other["requires"] = new_requires

    for other in state["lessons"]:
        if other.get("type") == "combined":
            combines = other.get("combines", [])
            new_combines = [c for c in combines if c != N]
            if new_combines != combines:
                other["combines"] = new_combines

    state["lessons"] = [l for l in state["lessons"] if l["id"] != N]

    _reindex_lessons(state, N)

    state["history"].append(
        {
            "timestamp": _now(),
            "action": "lesson_removed",
            "lesson_id": N,
            "title": title,
        }
    )
    _write_state(args.id, state)
    print(f"Removed Lesson {N}: {title}. Reindexed subsequent lessons.")


def cmd_edit_lesson(args):
    state = _read_state(args.id)
    lesson = _find_lesson(state, args.lesson)
    N = args.lesson
    changed_fields = []

    if args.title is not None:
        lesson["title"] = args.title
        changed_fields.append("title")
    if args.core_idea is not None:
        lesson["core_idea"] = args.core_idea
        changed_fields.append("core_idea")
    if args.type is not None:
        if args.type == "combined":
            has_integrative = args.integrative_idea is not None or lesson.get("integrative_idea")
            has_combines = args.combines is not None or lesson.get("combines")
            if not has_integrative:
                print("Error: --integrative-idea is required for combined lessons", file=sys.stderr)
                sys.exit(1)
            if not has_combines:
                print("Error: --combines is required for combined lessons", file=sys.stderr)
                sys.exit(1)
        lesson["type"] = args.type
        changed_fields.append("type")
    if args.integrative_idea is not None:
        lesson["integrative_idea"] = args.integrative_idea
        changed_fields.append("integrative_idea")
    if args.combines is not None:
        combine_ids = [int(i.strip()) for i in args.combines.split(",")]
        existing_ids = {l["id"] for l in state["lessons"]}
        for cid in combine_ids:
            if cid not in existing_ids:
                print(
                    f"Error: combined lesson references prerequisite {cid} "
                    f"which does not exist",
                    file=sys.stderr,
                )
                sys.exit(1)
        lesson["combines"] = combine_ids
        changed_fields.append("combines")

    if not changed_fields:
        print("No changes specified.")
        return

    state["history"].append(
        {
            "timestamp": _now(),
            "action": "lesson_edited",
            "lesson_id": N,
            "fields": changed_fields,
        }
    )
    _write_state(args.id, state)
    print(f"Updated Lesson {N}: {lesson['title']}")


def cmd_insert_lesson(args):
    state = _read_state(args.id)
    _find_lesson(state, args.after)
    N = args.after

    lessons = state["lessons"]
    max_id = max(l["id"] for l in lessons)

    lesson_type = args.type or "unit"
    new_lesson = {
        "id": max_id + 1000,
        "title": args.title,
        "core_idea": args.core_idea or "",
        "status": "pending",
        "anki_cards_created": [],
        "knowledge_check_results": [],
        "type": lesson_type,
        "units": [],
        "requires": [],
    }

    if lesson_type == "combined":
        if not args.combines:
            print("Error: --combines is required for combined lessons", file=sys.stderr)
            sys.exit(1)
        combine_ids = [int(i.strip()) for i in args.combines.split(",")]
        existing_ids = {l["id"] for l in lessons}
        for cid in combine_ids:
            if cid not in existing_ids:
                print(
                    f"Error: combined lesson references prerequisite {cid} "
                    f"which does not exist",
                    file=sys.stderr,
                )
                sys.exit(1)
        new_lesson["combines"] = combine_ids
        if args.integrative_idea:
            new_lesson["integrative_idea"] = args.integrative_idea

    insert_idx = None
    for i, l in enumerate(lessons):
        if l["id"] == N:
            insert_idx = i + 1
            break

    lessons.insert(insert_idx, new_lesson)

    _reindex_lessons(state, N + 1)

    inserted_id = N + 1

    state["history"].append(
        {
            "timestamp": _now(),
            "action": "lesson_inserted",
            "lesson_id": inserted_id,
            "title": args.title,
            "after": N,
        }
    )
    _write_state(args.id, state)
    print(f"Inserted Lesson {inserted_id}: {args.title} (after Lesson {N}). Reindexed subsequent lessons.")


def cmd_add_unit(args):
    state = _read_state(args.id)
    lesson = _find_lesson(state, args.lesson)
    N = args.lesson

    next_idx = _next_unit_index(lesson)
    unit_id = f"u_{N}_{next_idx}"

    unit = {
        "id": unit_id,
        "title": args.title,
        "summary": args.summary,
    }
    lesson.setdefault("units", []).append(unit)

    state["history"].append(
        {
            "timestamp": _now(),
            "action": "unit_added",
            "lesson_id": N,
            "unit_id": unit_id,
            "title": args.title,
        }
    )
    _write_state(args.id, state)
    print(f"Added unit {unit_id} to Lesson {N}: {args.title}")


def cmd_remove_unit(args):
    state = _read_state(args.id)
    unit_id = args.unit_id

    owner = _find_unit_owner(state, unit_id)
    if owner is None:
        print(f"Error: unit '{unit_id}' not found in any lesson", file=sys.stderr)
        sys.exit(1)

    N = owner["id"]
    owner["units"] = [u for u in owner["units"] if u["id"] != unit_id]

    removed_count = 0
    for lesson in state["lessons"]:
        requires = lesson.get("requires", [])
        if unit_id in requires:
            new_requires = [r for r in requires if r != unit_id]
            lesson["requires"] = new_requires
            removed_count += 1

    state["history"].append(
        {
            "timestamp": _now(),
            "action": "unit_removed",
            "lesson_id": N,
            "unit_id": unit_id,
        }
    )
    _write_state(args.id, state)
    print(f"Removed unit {unit_id} from Lesson {N}. Cleaned up {removed_count} requires references.")


def cmd_add_require(args):
    state = _read_state(args.id)
    lesson = _find_lesson(state, args.lesson)
    N = args.lesson
    unit_id = args.unit_id

    owner = _find_unit_owner(state, unit_id)
    if owner is None:
        print(f"Error: unit '{unit_id}' not found in any lesson", file=sys.stderr)
        sys.exit(1)

    if owner["id"] == N:
        print(f"Error: lesson {N} cannot require its own unit '{unit_id}'", file=sys.stderr)
        sys.exit(1)

    requires = lesson.setdefault("requires", [])
    if unit_id in requires:
        print(f"Error: unit '{unit_id}' is already a requirement of Lesson {N}", file=sys.stderr)
        sys.exit(1)

    requires.append(unit_id)

    state["history"].append(
        {
            "timestamp": _now(),
            "action": "require_added",
            "lesson_id": N,
            "unit_id": unit_id,
        }
    )
    _write_state(args.id, state)
    print(f"Added requirement {unit_id} to Lesson {N}: {lesson['title']}")


def cmd_remove_require(args):
    state = _read_state(args.id)
    lesson = _find_lesson(state, args.lesson)
    N = args.lesson
    unit_id = args.unit_id

    requires = lesson.get("requires", [])
    if unit_id not in requires:
        print(f"Warning: unit '{unit_id}' is not a requirement of Lesson {N}")
        return

    lesson["requires"] = [r for r in requires if r != unit_id]

    state["history"].append(
        {
            "timestamp": _now(),
            "action": "require_removed",
            "lesson_id": N,
            "unit_id": unit_id,
        }
    )
    _write_state(args.id, state)
    print(f"Removed requirement {unit_id} from Lesson {N}")


def cmd_move_lesson(args):
    state = _read_state(args.id)
    lesson = _find_lesson(state, args.lesson)
    _find_lesson(state, args.after)
    N = args.lesson
    M = args.after
    title = lesson["title"]

    if N == M:
        print(f"Warning: Lesson {N} is already at position after {M}. Nothing to move.")
        return

    lessons = state["lessons"]

    n_idx = next(i for i, l in enumerate(lessons) if l["id"] == N)
    moving = lessons.pop(n_idx)

    m_idx = next(i for i, l in enumerate(lessons) if l["id"] == M)
    lessons.insert(m_idx + 1, moving)

    start = min(N, M)
    _reindex_lessons(state, start)

    state["history"].append(
        {
            "timestamp": _now(),
            "action": "lesson_moved",
            "lesson_id": N,
            "after": M,
        }
    )
    _write_state(args.id, state)
    print(f"Moved Lesson {N}: {title} to after Lesson {M}. Reindexed affected lessons.")


def cmd_export(args):
    state = _read_state(args.id)

    runtime_fields = {
        "status", "anki_cards_created", "knowledge_check_results",
        "completed_at", "content_summary",
    }

    exported_lessons = []
    for lesson in state["lessons"]:
        export_lesson = {}
        for key, value in lesson.items():
            if key not in runtime_fields:
                export_lesson[key] = value
        exported_lessons.append(export_lesson)

    export_data = {
        "id": state["id"],
        "name": state["name"],
        "lessons": exported_lessons,
    }

    json_output = json.dumps(export_data, indent=2) + "\n"

    if args.output:
        with open(args.output, "w") as f:
            f.write(json_output)
        print(f"Exported curriculum '{state['name']}' to {args.output}")
    else:
        sys.stdout.write(json_output)


def cmd_list(args):
    paths = sorted(STATE_DIR.glob("*.json"))
    if not paths:
        print("No curricula found in state/ directory.")
        return

    print(f"{'ID':<20} {'Name':<30} {'Type':<12} {'Progress':<12} {'Updated'}")
    print("-" * 90)
    for path in paths:
        with open(path) as f:
            state = json.load(f)
        cid = state.get("id", path.stem)
        name = state.get("name", "")
        lessons = state.get("lessons", [])
        if "id" not in state:
            continue
        total = len(lessons)
        completed = sum(1 for l in lessons if l.get("status") == "completed")
        pct = f"{completed}/{total} ({completed * 100 // total}%)" if total else "0/0"
        updated = state.get("updated_at", "")[:10]

        combined_count = sum(1 for l in lessons if l.get("type") == "combined")
        unit_count = total - combined_count
        if combined_count > 0:
            type_str = f"{unit_count}u + {combined_count}c"
        else:
            type_str = f"{total}u"

        print(f"  {cid:<18}  {name:<28}  {type_str:<10}  {pct:<10}  {updated}")

    print(f"\n{len(paths)} curricula total.")


def cmd_pace(args):
    state = _read_state(args.id)

    if args.set_target is not None:
        if args.set_target <= 0:
            print("Error: target must be a positive integer", file=sys.stderr)
            sys.exit(1)
        state["pace"] = {
            "type": "daily",
            "target": args.set_target,
            "set_at": _now(),
        }
        _write_state(args.id, state)
        print(f"Pace target set: {args.set_target} lessons/day for '{state['name']}'")
        return

    if args.set_deadline is not None:
        try:
            deadline_date = date.fromisoformat(args.set_deadline)
        except ValueError:
            print(
                f"Error: invalid date format '{args.set_deadline}'. Use YYYY-MM-DD.",
                file=sys.stderr,
            )
            sys.exit(1)
        today = date.today()
        if deadline_date <= today:
            print(
                f"Error: deadline '{args.set_deadline}' is in the past or today. "
                f"Must be a future date.",
                file=sys.stderr,
            )
            sys.exit(1)
        total = len(state["lessons"])
        completed = sum(1 for l in state["lessons"] if l["status"] == "completed")
        remaining = total - completed
        days_left = (deadline_date - today).days
        if remaining == 0:
            print("All lessons already completed. No pace needed.")
            return
        target = remaining / days_left
        state["pace"] = {
            "type": "deadline",
            "deadline": args.set_deadline,
            "target": round(target, 4),
            "set_at": _now(),
        }
        _write_state(args.id, state)
        print(
            f"Pace target set: {target:.1f} lessons/day to finish by "
            f"{args.set_deadline} ({remaining} lessons in {days_left} days)"
        )
        return

    pace = state.get("pace")
    if not pace:
        print(f"Curriculum: {state['name']} ({state['id']})")
        print("  No pace target set.")
        print("  Use --set-target N or --set-deadline YYYY-MM-DD to set one.")
        return

    _show_pace_details(state)


def _show_pace_details(state: dict) -> None:
    pace = state["pace"]
    stats = _calculate_pace_stats(state)
    if not stats:
        return

    icons = {"on_track": "✓", "ahead": "▼", "behind": "▲"}
    labels = {"on_track": "ON TRACK", "ahead": "AHEAD", "behind": "BEHIND"}
    icon = icons[stats["status"]]
    label = labels[stats["status"]]

    print(f"Curriculum: {state['name']} ({state['id']})")
    set_date = pace["set_at"][:10]
    target_str = _target_display(stats["target"])
    if pace["type"] == "daily":
        print(f"  Pace target: {target_str} (set {set_date})")
    else:
        print(f"  Pace target: {target_str} — deadline {pace['deadline']} (set {set_date})")
    print()

    pct = stats["completed"] * 100 // stats["total"] if stats["total"] > 0 else 0
    print(f"  Completed:  {stats['completed']} / {stats['total']} ({pct}%)")
    print(f"  Days since start: {stats['days_elapsed']}")

    if pace["type"] == "deadline":
        print(
            f"  Required:   {stats['required']} lessons "
            f"(to meet {pace['deadline']})"
        )
    else:
        print(
            f"  Required:   {stats['required']} lessons "
            f"({target_str} × {stats['days_elapsed']} days)"
        )

    if stats["status"] == "behind":
        print(
            f"  Actual rate: {stats['actual_rate']:.1f}/day "
            f"{icon} {label} by {stats['diff']} lessons"
        )
    elif stats["status"] == "ahead":
        print(
            f"  Actual rate: {stats['actual_rate']:.1f}/day "
            f"{icon} {label} by {stats['diff']} lessons"
        )
    else:
        print(
            f"  Actual rate: {stats['actual_rate']:.1f}/day "
            f"{icon} {label}"
        )

    print(f"  Projected finish: {stats['projected_finish']}")


def cmd_graph(args):
    state = _read_state(args.id)
    lessons = state["lessons"]

    unit_to_lesson = {}
    for lesson in lessons:
        for unit in lesson.get("units", []):
            unit_to_lesson[unit["id"]] = lesson["id"]

    edges = {}
    for lesson in lessons:
        for unit_id in lesson.get("requires", []):
            owner_id = unit_to_lesson.get(unit_id)
            if owner_id is not None and owner_id != lesson["id"]:
                key = (owner_id, lesson["id"])
                edges[key] = edges.get(key, 0) + 1

    def _node_color(lesson):
        if lesson["status"] == "completed":
            return "#4CAF50"
        if lesson["status"] == "in_progress":
            return "#FF9800"
        ok, _ = _check_prerequisites(state, lesson)
        if ok:
            return "#2196F3"
        return "#9E9E9E"

    modules = _get_module_boundaries(lessons)

    lines = []
    lines.append("digraph curriculum {")
    lines.append("    rankdir=TB;")
    lines.append("    node [shape=box, style=\"rounded,filled\", fontname=\"Helvetica\"];")
    lines.append("    edge [fontname=\"Helvetica\", fontsize=10];")
    lines.append("")

    lines.append("    subgraph cluster_legend {")
    lines.append("        label=\"Legend\";")
    lines.append("        style=dashed;")
    lines.append("        fontname=\"Helvetica\";")
    lines.append("        legend_completed [label=\"Completed\", fillcolor=\"#4CAF50\", fontcolor=white];")
    lines.append("        legend_in_progress [label=\"In Progress\", fillcolor=\"#FF9800\", fontcolor=white];")
    lines.append("        legend_available [label=\"Available\", fillcolor=\"#2196F3\", fontcolor=white];")
    lines.append("        legend_blocked [label=\"Blocked\", fillcolor=\"#9E9E9E\", fontcolor=white];")
    lines.append("    }")
    lines.append("")

    for start_idx, end_idx, mod_name in modules:
        cluster_id = mod_name.replace(" ", "_").lower()
        lines.append(f"    subgraph cluster_{cluster_id} {{")
        lines.append(f"        label=\"{mod_name}\";")
        lines.append(f"        fontname=\"Helvetica\";")
        for i in range(start_idx, end_idx + 1):
            lesson = lessons[i]
            lid = lesson["id"]
            color = _node_color(lesson)
            title_escaped = lesson["title"].replace('"', '\\"')
            label = f"L{lid}: {title_escaped}"
            lines.append(
                f'        node_{lid} [label="{label}", fillcolor="{color}", fontcolor=white];'
            )
        lines.append("    }")
        lines.append("")

    for (src, dst), weight in sorted(edges.items()):
        lines.append(f"    node_{src} -> node_{dst} [weight={weight}];")

    lines.append("}")

    dot_source = "\n".join(lines) + "\n"

    if args.format == "dot" or (not args.output and args.format != "png"):
        sys.stdout.write(dot_source)
    else:
        if not args.output:
            print("Error: --output required for PNG format", file=sys.stderr)
            sys.exit(1)
        with tempfile.NamedTemporaryFile(mode="w", suffix=".dot", delete=False) as f:
            f.write(dot_source)
            tmp_path = f.name
        try:
            result = subprocess.run(
                ["dot", "-Tpng", tmp_path, "-o", args.output],
                capture_output=True, text=True,
            )
            if result.returncode != 0:
                print(f"Error: dot failed: {result.stderr}", file=sys.stderr)
                sys.exit(1)
            print(f"Graph written to {args.output}")
        finally:
            os.unlink(tmp_path)


def cmd_workspace(args):
    state = _read_state(args.id)
    cid = state["id"]
    ws_dir = WORKSPACE_ROOT / cid

    if args.create:
        ws_dir.mkdir(parents=True, exist_ok=True)
        print(f"Created workspace: {ws_dir}")
        return

    if args.list_ws:
        if not ws_dir.exists():
            print(f"Workspace {ws_dir} does not exist. Use --create to make it.")
            return
        print(f"Workspace: {ws_dir}")
        entries = sorted(ws_dir.iterdir())
        if not entries:
            print("  (empty)")
        else:
            for entry in entries:
                marker = "/" if entry.is_dir() else ""
                print(f"  {entry.name}{marker}")
        return

    if ws_dir.exists():
        print(f"Workspace exists: {ws_dir}")
        count = sum(1 for _ in ws_dir.iterdir())
        print(f"  {count} entries. Use --list to see contents.")
    else:
        print(f"Workspace does not exist: {ws_dir}")
        print(f"  Use --create to create it.")


def _yaml_str(value) -> str:
    """Render a Python string as a safe double-quoted YAML scalar.

    json.dumps escaping (quotes, backslashes, control chars) is a valid
    subset of YAML double-quoted string syntax.
    """
    return json.dumps(str(value), ensure_ascii=False)


def _assignment_front_matter(state: dict, assignment: dict) -> str:
    """Render the YAML front-matter block for an assignment (spec §4.2).

    Values are read from the assignment dict (the JSON source of truth),
    so status/score/completed_at always mirror the state file.
    """
    triggers = assignment.get("trigger_lessons") or []
    trigger_str = "[{}]".format(", ".join(str(t) for t in triggers))
    score = assignment.get("score")
    completed_at = assignment.get("completed_at")
    created_at = assignment.get("created_at")
    return (
        "---\n"
        f"assignment_id: {assignment['id']}\n"
        f"curriculum_id: {state['id']}\n"
        f"title: {_yaml_str(assignment['title'])}\n"
        f"status: {assignment['status']}\n"
        f"trigger_lessons: {trigger_str}\n"
        f"score: {score if score is not None else 'null'}\n"
        f"created_at: {_yaml_str(created_at) if created_at else 'null'}\n"
        f"completed_at: {_yaml_str(completed_at) if completed_at else 'null'}\n"
        "---\n"
    )


def _split_front_matter(text: str):
    """Split a README into (front-matter block incl. delimiters, body).

    The front-matter block is the text between the first two lines that
    consist solely of '---'. Returns (None, text) if no such block exists.
    """
    lines = text.splitlines(keepends=True)
    if not lines or lines[0].rstrip("\r\n") != "---":
        return None, text
    for i in range(1, len(lines)):
        if lines[i].rstrip("\r\n") == "---":
            return "".join(lines[: i + 1]), "".join(lines[i + 1 :])
    return None, text


def _sync_assignment_front_matter(state: dict, assignment: dict) -> bool:
    """Rewrite ONLY the front-matter block of an assignment README.md.

    The markdown body is preserved byte-for-byte. Tolerates a missing
    README or a README without front-matter by skipping with a stderr
    note (never raises, never appends content).
    Returns True if the file was rewritten.
    """
    ws_path = assignment.get("workspace_path")
    if not ws_path:
        print(f"Warning: assignment {assignment.get('id')} has no workspace_path; skipping front-matter sync.", file=sys.stderr)
        return False
    readme_path = Path(ws_path) / "README.md"
    if not readme_path.exists():
        print(f"Warning: README not found at {readme_path}; skipping front-matter sync.", file=sys.stderr)
        return False
    try:
        text = readme_path.read_text()
    except OSError as e:
        print(f"Warning: cannot read {readme_path} ({e}); skipping front-matter sync.", file=sys.stderr)
        return False
    existing, body = _split_front_matter(text)
    if existing is None:
        print(f"Warning: no front-matter block in {readme_path}; skipping front-matter sync.", file=sys.stderr)
        return False
    new_fm = _assignment_front_matter(state, assignment)
    if new_fm == existing and not body:
        return True
    readme_path.write_text(new_fm + body)
    return True


def _find_assignment(state: dict, assignment_id: int) -> dict:
    for asgn in state.get("assignments", []):
        if asgn["id"] == assignment_id:
            return asgn
    print(
        f"Error: Assignment {assignment_id} not found in curriculum '{state['id']}'",
        file=sys.stderr,
    )
    sys.exit(1)


def _check_unlock_assignments(state: dict) -> list:
    completed_lessons = {l["id"] for l in state["lessons"] if l["status"] == "completed"}
    newly_unlocked = []
    for asgn in state.get("assignments", []):
        if asgn["status"] != "locked":
            continue
        triggers = set(asgn.get("trigger_lessons", []))
        if triggers and triggers.issubset(completed_lessons):
            asgn["status"] = "available"
            newly_unlocked.append(asgn)

    if newly_unlocked:
        names = ", ".join(f'"{a["title"]}"' for a in newly_unlocked)
        print()
        print(f"Assignments unlocked: {names}")
    return newly_unlocked


def cmd_add_assignment(args):
    state = _read_state(args.id)

    assignments = state.get("assignments", [])
    next_id = max([a["id"] for a in assignments], default=0) + 1

    trigger_ids = []
    if args.triggers:
        trigger_ids = [int(t.strip()) for t in args.triggers.split(",")]
        existing_ids = {l["id"] for l in state["lessons"]}
        for tid in trigger_ids:
            if tid not in existing_ids:
                print(
                    f"Error: trigger lesson {tid} does not exist in the curriculum",
                    file=sys.stderr,
                )
                sys.exit(1)

    cid = state["id"]
    ws_dir = WORKSPACE_ROOT / cid / f"assignment-{next_id}"
    ws_dir.mkdir(parents=True, exist_ok=True)

    completed_lessons = {l["id"] for l in state["lessons"] if l["status"] == "completed"}
    status = "locked"
    if not trigger_ids or set(trigger_ids).issubset(completed_lessons):
        status = "available"

    assignment = {
        "id": next_id,
        "title": args.title,
        "spec": args.spec,
        "status": status,
        "trigger_lessons": trigger_ids,
        "workspace_path": str(ws_dir),
        "created_at": _now(),
        "completed_at": None,
    }

    readme_path = ws_dir / "README.md"
    with open(readme_path, "w") as f:
        f.write(_assignment_front_matter(state, assignment))
        f.write("\n")
        f.write(f"# Assignment {next_id}: {args.title}\n\n")
        f.write(f"{args.spec}\n")

    if "assignments" not in state:
        state["assignments"] = []
    state["assignments"].append(assignment)

    state["history"].append(
        {
            "timestamp": _now(),
            "action": "assignment_added",
            "assignment_id": next_id,
            "title": args.title,
        }
    )
    _write_state(args.id, state)
    print(f"Added Assignment {next_id}: {args.title} (status: {assignment['status']})")
    print(f"  Workspace: {ws_dir}")


def cmd_remove_assignment(args):
    state = _read_state(args.id)
    asgn = _find_assignment(state, args.assignment)
    N = args.assignment
    title = asgn["title"]

    old_ws = Path(asgn.get("workspace_path", ""))
    if old_ws.exists():
        import shutil
        shutil.rmtree(old_ws)

    state["assignments"] = [a for a in state["assignments"] if a["id"] != N]

    cid = state["id"]
    for a in state["assignments"]:
        if a["id"] > N:
            new_id = a["id"] - 1
            new_dir = WORKSPACE_ROOT / cid / f"assignment-{new_id}"
            old_path = Path(a["workspace_path"])
            if old_path.exists() and old_path != new_dir:
                if new_dir.exists():
                    import shutil
                    shutil.rmtree(new_dir)
                old_path.rename(new_dir)
                a["workspace_path"] = str(new_dir)
            else:
                a["workspace_path"] = str(new_dir)
            a["id"] = new_id

    state["history"].append(
        {
            "timestamp": _now(),
            "action": "assignment_removed",
            "assignment_id": N,
            "title": title,
        }
    )
    _write_state(args.id, state)
    print(f"Removed Assignment {N}: {title}. Reindexed subsequent assignments.")


def cmd_assignments(args):
    state = _read_state(args.id)
    assignments = state.get("assignments", [])
    if not assignments:
        print(f"No assignments for curriculum '{state['name']}'.")
        return

    print(f"Assignments for: {state['name']} ({state['id']})")
    print()

    status_marks = {
        "locked": "[LOCKED]",
        "available": "[OPEN]",
        "in_progress": "[>]",
        "completed": "[x]",
    }
    for asgn in assignments:
        mark = status_marks.get(asgn["status"], "[?]")
        triggers = ", ".join(str(t) for t in asgn.get("trigger_lessons", [])) or "none"
        extra = ""
        if asgn.get("completed_at"):
            extra = f" — completed {asgn['completed_at']}"
        print(f"  {mark} Assignment {asgn['id']}: {asgn['title']}")
        print(f"         Prerequisites: {triggers}")
        print(f"         Workspace: {asgn.get('workspace_path', 'N/A')}{extra}")

    total = len(assignments)
    completed = sum(1 for a in assignments if a["status"] == "completed")
    available = sum(1 for a in assignments if a["status"] == "available")
    locked = sum(1 for a in assignments if a["status"] == "locked")
    in_progress = sum(1 for a in assignments if a["status"] == "in_progress")
    print(f"\n  Summary: {completed}/{total} completed "
          f"({locked} locked, {available} open, {in_progress} in-progress)")


def cmd_assignment_start(args):
    state = _read_state(args.id)
    asgn = _find_assignment(state, args.assignment)

    if asgn["status"] == "locked":
        print(
            f"Error: Assignment {args.assignment} is locked. "
            f"Complete prerequisite lessons first.",
            file=sys.stderr,
        )
        sys.exit(1)

    if asgn["status"] == "completed":
        print(f"Warning: Assignment {args.assignment} is already completed. Overriding.")

    asgn["status"] = "in_progress"
    asgn.pop("completed_at", None)

    state["history"].append(
        {
            "timestamp": _now(),
            "action": "assignment_started",
            "assignment_id": args.assignment,
        }
    )
    _write_state(args.id, state)
    _sync_assignment_front_matter(state, asgn)
    print(f"Started Assignment {args.assignment}: {asgn['title']}")


def cmd_assignment_complete(args):
    state = _read_state(args.id)
    asgn = _find_assignment(state, args.assignment)

    asgn["status"] = "completed"
    asgn["completed_at"] = _now()

    history_entry = {
        "timestamp": _now(),
        "action": "assignment_completed",
        "assignment_id": args.assignment,
    }
    if args.score:
        asgn["score"] = args.score
        history_entry["score"] = args.score
    state["history"].append(history_entry)

    _write_state(args.id, state)
    _sync_assignment_front_matter(state, asgn)
    msg = f"Completed Assignment {args.assignment}: {asgn['title']}"
    if args.score:
        msg += f" (score: {args.score})"
    print(msg)


def cmd_practice_status(args):
    state = _read_state(args.id)
    practice = _read_practice(args.id)
    if practice is None:
        print("No practice state")
        return

    print(f"Practice status: {state['name']} ({state['id']})")
    modules = practice.get("modules", {})
    if not modules:
        print("  (no modules)")
        return
    for module_id in sorted(modules):
        m = modules[module_id]
        status = m.get("status", "not_started")
        streak = m.get("streak", 0)
        best = m.get("bestStreak", 0)
        attempts = m.get("attempts", 0)
        threshold = m.get("masteryThreshold", 3)
        print(
            f"  [{status}] {module_id} — "
            f"streak {streak}/{threshold}, best {best}, attempts {attempts}"
        )


def cmd_practice_record(args):
    state = _read_state(args.id)

    try:
        x_str, y_str = args.score.split("/", 1)
        x = int(x_str.strip())
        y = int(y_str.strip())
    except ValueError:
        print(
            f"Error: invalid score '{args.score}'. Use the form X/Y (e.g. 5/5).",
            file=sys.stderr,
        )
        sys.exit(1)
    if y <= 0 or x < 0 or x > y:
        print(
            f"Error: invalid score '{args.score}'. Expected 0 <= X <= Y with Y > 0.",
            file=sys.stderr,
        )
        sys.exit(1)

    practice = _read_practice(args.id)
    if practice is None:
        practice = {"curriculum_id": state["id"], "modules": {}}

    modules = practice.setdefault("modules", {})
    module = modules.get(args.module)
    if module is None:
        module = {
            "status": "not_started",
            "streak": 0,
            "bestStreak": 0,
            "attempts": 0,
            "history": [],
        }
        modules[args.module] = module

    threshold = _module_mastery_threshold(args.id, args.module)
    module["masteryThreshold"] = threshold

    perfect = x == y
    current_status = module.get("status", "not_started")

    if perfect:
        module["streak"] = module.get("streak", 0) + 1
        module["bestStreak"] = max(module.get("bestStreak", 0), module["streak"])
        if module["streak"] >= threshold:
            module["status"] = "mastered"
        elif current_status != "mastered":
            module["status"] = "practicing"
    else:
        module["streak"] = 0
        if current_status != "mastered":
            module["status"] = "practicing"

    module["attempts"] = module.get("attempts", 0) + 1

    history_entry = {"ts": _now(), "score": args.score}
    if args.question_type:
        history_entry["questionType"] = args.question_type
    module.setdefault("history", []).append(history_entry)

    _write_practice(args.id, practice)
    print(
        f"Recorded {args.module}: {args.score} "
        f"(status: {module['status']}, streak: {module['streak']}, attempts: {module['attempts']})"
    )


def cmd_practice_reset(args):
    _read_state(args.id)
    practice = _read_practice(args.id)
    if practice is None:
        print(f"No practice state for curriculum '{args.id}'; nothing to reset.")
        return

    modules = practice.get("modules", {})
    if args.module in modules:
        del modules[args.module]
        _write_practice(args.id, practice)
        print(f"Reset practice state for module '{args.module}'.")
    else:
        print(f"Module '{args.module}' has no practice state.")


def main():
    parser = argparse.ArgumentParser(
        description="Curriculum state manager for the educational-loop skill."
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_init = sub.add_parser("init", help="Create a new curriculum")
    p_init.add_argument("--id", required=True, help="Unique curriculum identifier")
    p_init.add_argument("--name", required=True, help="Human-readable curriculum name")
    p_init.add_argument("--plan-file", required=True, help="Path to JSON lesson plan file")

    p_status = sub.add_parser("status", help="Show current progress")
    p_status.add_argument("--id", required=True)

    p_history = sub.add_parser("history", help="Show status-change history")
    p_history.add_argument("--id", required=True)

    p_plans = sub.add_parser("plans", help="Show the full lesson plan")
    p_plans.add_argument("--id", required=True)

    p_next = sub.add_parser("next", help="Show the next pending lesson")
    p_next.add_argument("--id", required=True)

    p_start = sub.add_parser("start", help="Mark a lesson as in-progress")
    p_start.add_argument("--id", required=True)
    p_start.add_argument("--lesson", type=int, required=True)

    p_complete = sub.add_parser("complete", help="Mark a lesson as completed")
    p_complete.add_argument("--id", required=True)
    p_complete.add_argument("--lesson", type=int, required=True)
    p_complete.add_argument("--score", help="Knowledge check score (e.g. 4/5)")
    p_complete.add_argument("--mistakes", help="Comma-separated question IDs missed")
    p_complete.add_argument("--anki-ids", help="Comma-separated Anki note IDs created")
    p_complete.add_argument("--summary", help="Brief summary of key ideas taught in this lesson")

    p_reset = sub.add_parser("reset", help="Reset a lesson back to pending")
    p_reset.add_argument("--id", required=True)
    p_reset.add_argument("--lesson", type=int, required=True)

    p_add = sub.add_parser("add-lesson", help="Append a new lesson to an existing plan")
    p_add.add_argument("--id", required=True)
    p_add.add_argument("--title", required=True)
    p_add.add_argument("--core-idea", default="")
    p_add.add_argument("--type", default="unit", help="Lesson type: 'unit' or 'combined'")
    p_add.add_argument("--combines", default=None, help="Comma-separated prerequisite lesson IDs (required for combined)")
    p_add.add_argument("--integrative-idea", default=None, help="Integrative idea description (for combined lessons)")

    p_list = sub.add_parser("list", help="List all curricula")

    p_pace = sub.add_parser("pace", help="Set and view pace tracking")
    p_pace.add_argument("--id", required=True)
    p_pace.add_argument("--set-target", type=int, default=None, help="Set daily lessons target")
    p_pace.add_argument("--set-deadline", default=None, help="Set deadline date (YYYY-MM-DD)")

    p_graph = sub.add_parser("graph", help="Generate dependency graph")
    p_graph.add_argument("--id", required=True)
    p_graph.add_argument("--output", default=None, help="Output file path (for PNG)")
    p_graph.add_argument("--format", default=None, choices=["dot", "png"], help="Output format (default: png with --output, dot otherwise)")

    p_remove_lesson = sub.add_parser("remove-lesson", help="Remove a lesson from the plan and reindex")
    p_remove_lesson.add_argument("--id", required=True)
    p_remove_lesson.add_argument("--lesson", type=int, required=True)

    p_edit_lesson = sub.add_parser("edit-lesson", help="Edit fields of an existing lesson")
    p_edit_lesson.add_argument("--id", required=True)
    p_edit_lesson.add_argument("--lesson", type=int, required=True)
    p_edit_lesson.add_argument("--title", default=None)
    p_edit_lesson.add_argument("--core-idea", default=None)
    p_edit_lesson.add_argument("--type", default=None, help="Lesson type: 'unit' or 'combined'")
    p_edit_lesson.add_argument("--integrative-idea", default=None)
    p_edit_lesson.add_argument("--combines", default=None, help="Comma-separated prerequisite lesson IDs")

    p_insert_lesson = sub.add_parser("insert-lesson", help="Insert a new lesson after a specified lesson")
    p_insert_lesson.add_argument("--id", required=True)
    p_insert_lesson.add_argument("--after", type=int, required=True, help="Insert after this lesson ID")
    p_insert_lesson.add_argument("--title", required=True)
    p_insert_lesson.add_argument("--core-idea", default="")
    p_insert_lesson.add_argument("--type", default="unit", help="Lesson type: 'unit' or 'combined'")
    p_insert_lesson.add_argument("--integrative-idea", default=None)
    p_insert_lesson.add_argument("--combines", default=None, help="Comma-separated prerequisite lesson IDs (required for combined)")

    p_add_unit = sub.add_parser("add-unit", help="Add a unit to a lesson")
    p_add_unit.add_argument("--id", required=True)
    p_add_unit.add_argument("--lesson", type=int, required=True)
    p_add_unit.add_argument("--title", required=True)
    p_add_unit.add_argument("--summary", required=True)

    p_remove_unit = sub.add_parser("remove-unit", help="Remove a unit from its lesson")
    p_remove_unit.add_argument("--id", required=True)
    p_remove_unit.add_argument("--unit-id", required=True, help="Unit ID (e.g. u_5_2)")

    p_add_require = sub.add_parser("add-require", help="Add a prerequisite unit requirement to a lesson")
    p_add_require.add_argument("--id", required=True)
    p_add_require.add_argument("--lesson", type=int, required=True)
    p_add_require.add_argument("--unit-id", required=True, help="Prerequisite unit ID (e.g. u_3_1)")

    p_remove_require = sub.add_parser("remove-require", help="Remove a prerequisite unit requirement from a lesson")
    p_remove_require.add_argument("--id", required=True)
    p_remove_require.add_argument("--lesson", type=int, required=True)
    p_remove_require.add_argument("--unit-id", required=True, help="Unit ID to remove from requires (e.g. u_3_1)")

    p_move_lesson = sub.add_parser("move-lesson", help="Move a lesson to a new position after another lesson")
    p_move_lesson.add_argument("--id", required=True)
    p_move_lesson.add_argument("--lesson", type=int, required=True)
    p_move_lesson.add_argument("--after", type=int, required=True, help="Move after this lesson ID")

    p_export = sub.add_parser("export", help="Export curriculum to a plan JSON file")
    p_export.add_argument("--id", required=True)
    p_export.add_argument("--output", default=None, help="Output file path (default: stdout)")

    p_workspace = sub.add_parser("workspace", help="Manage the curriculum workspace directory")
    p_workspace.add_argument("--id", required=True)
    p_workspace.add_argument("--create", action="store_true", default=False, help="Create the workspace directory")
    p_workspace.add_argument("--list", dest="list_ws", action="store_true", default=False, help="List workspace contents")

    p_add_asgn = sub.add_parser("add-assignment", help="Create a new assignment")
    p_add_asgn.add_argument("--id", required=True)
    p_add_asgn.add_argument("--title", required=True)
    p_add_asgn.add_argument("--spec", required=True, help="Assignment specification / description")
    p_add_asgn.add_argument("--triggers", default=None, help="Comma-separated lesson IDs that unlock this assignment")

    p_remove_asgn = sub.add_parser("remove-assignment", help="Remove an assignment and reindex")
    p_remove_asgn.add_argument("--id", required=True)
    p_remove_asgn.add_argument("--assignment", type=int, required=True)

    p_assignments = sub.add_parser("assignments", help="List all assignments")
    p_assignments.add_argument("--id", required=True)

    p_asgn_start = sub.add_parser("assignment-start", help="Mark an assignment as in-progress")
    p_asgn_start.add_argument("--id", required=True)
    p_asgn_start.add_argument("--assignment", type=int, required=True)

    p_asgn_complete = sub.add_parser("assignment-complete", help="Mark an assignment as completed")
    p_asgn_complete.add_argument("--id", required=True)
    p_asgn_complete.add_argument("--assignment", type=int, required=True)
    p_asgn_complete.add_argument("--score", help="Assignment score (e.g. 85/100)")

    p_practice_status = sub.add_parser("practice-status", help="Show practice/mastery state for a curriculum")
    p_practice_status.add_argument("--id", required=True)

    p_practice_record = sub.add_parser("practice-record", help="Record a practice run result")
    p_practice_record.add_argument("--id", required=True)
    p_practice_record.add_argument("--module", required=True, help="Module ID")
    p_practice_record.add_argument("--score", required=True, help="Score as X/Y (e.g. 5/5)")
    p_practice_record.add_argument("--question-type", default=None, help="Question type ID")

    p_practice_reset = sub.add_parser("practice-reset", help="Reset a module's practice state")
    p_practice_reset.add_argument("--id", required=True)
    p_practice_reset.add_argument("--module", required=True, help="Module ID")

    args = parser.parse_args()

    commands = {
        "init": cmd_init,
        "status": cmd_status,
        "history": cmd_history,
        "plans": cmd_plans,
        "next": cmd_next,
        "start": cmd_start,
        "complete": cmd_complete,
        "reset": cmd_reset,
        "add-lesson": cmd_add_lesson,
        "list": cmd_list,
        "pace": cmd_pace,
        "graph": cmd_graph,
        "remove-lesson": cmd_remove_lesson,
        "edit-lesson": cmd_edit_lesson,
        "insert-lesson": cmd_insert_lesson,
        "add-unit": cmd_add_unit,
        "remove-unit": cmd_remove_unit,
        "add-require": cmd_add_require,
        "remove-require": cmd_remove_require,
        "move-lesson": cmd_move_lesson,
        "export": cmd_export,
        "workspace": cmd_workspace,
        "add-assignment": cmd_add_assignment,
        "remove-assignment": cmd_remove_assignment,
        "assignments": cmd_assignments,
        "assignment-start": cmd_assignment_start,
        "assignment-complete": cmd_assignment_complete,
        "practice-status": cmd_practice_status,
        "practice-record": cmd_practice_record,
        "practice-reset": cmd_practice_reset,
    }
    commands[args.command](args)


if __name__ == "__main__":
    main()
