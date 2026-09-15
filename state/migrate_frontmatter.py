#!/usr/bin/env python3
"""One-off migration: prepend §4.2 front-matter to existing assignment READMEs.

For every state/*.json curriculum and every assignment, prepend the YAML
front-matter block (built from the JSON source of truth) to the existing
README.md if it doesn't already have front-matter. The markdown body below
the front-matter is left untouched.

Run from the repo root:  python3 state/migrate_frontmatter.py
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import curriculum  # noqa: E402

STATE_DIR = Path(__file__).resolve().parent


def main() -> None:
    migrated = skipped = errored = 0
    for path in sorted(STATE_DIR.glob("*.json")):
        try:
            with open(path) as f:
                state = json.load(f)
        except (json.JSONDecodeError, OSError) as e:
            print(f"error: cannot read {path}: {e}", file=sys.stderr)
            errored += 1
            continue
        if not state.get("id") or not state.get("assignments"):
            print(f"skip (not a curriculum state): {path.name}")
            continue

        for asgn in state["assignments"]:
            ws_path = asgn.get("workspace_path")
            readme = Path(ws_path) / "README.md" if ws_path else None
            if readme is None or not readme.exists():
                print(
                    f"warning: README not found for assignment "
                    f"{asgn.get('id')} of {state['id']}",
                    file=sys.stderr,
                )
                errored += 1
                continue
            text = readme.read_text()
            existing, _ = curriculum._split_front_matter(text)
            if existing is not None:
                print(f"skip (has front-matter): {readme}")
                skipped += 1
                continue
            front_matter = curriculum._assignment_front_matter(state, asgn)
            readme.write_text(front_matter + text)
            print(f"migrated: {readme}")
            migrated += 1

    print(f"\nDone: {migrated} migrated, {skipped} already had front-matter, {errored} errors.")


if __name__ == "__main__":
    main()