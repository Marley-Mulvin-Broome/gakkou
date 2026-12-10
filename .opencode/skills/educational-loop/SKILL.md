---
name: educational-loop
description: Interactive tutoring loop with knowledge checks, spaced-repetition Anki card generation, and progress tracking. Use when the user asks to learn a new topic, says "teach me about X", or invokes a structured learning session.
---

# Educational Tutoring Loop

A structured 7-step interactive learning loop with spaced-repetition reinforcement.

## The 7-Step Loop

### Step 0: Pre-Test (Retrieval Priming)
Before teaching, use at least one of the following to activate prior knowledge. This improves retention via retrieval practice.

**Option A — Brain Dump:** Ask the user to write everything they recall about the topic in 1-2 minutes. Example: *"Before we start, write down everything you remember about logarithms from our last sessions — any rules, examples, or patterns."*

**Option B — Pre-Questions:** Pose 2-3 broad questions about the upcoming topic before any instruction. These prime curiosity. Example (before teaching derivatives): *"Q: What does 'rate of change' mean in plain English? Q: If you're driving and look at your speedometer, is that average speed or instantaneous speed?"*

**Option C — Last Lesson Link:** Explicitly bridge from the previous lesson. Ask the user to explain one thing from last time in their own words. Example: *"In one sentence, what did we learn about derivatives last lesson?"*

Choose whichever method best fits the topic. Do NOT teach or correct during this step — just receive what the user produces. Then transition naturally to Step 1.

### Step 1: Teach
Introduce the topic with clear, simple explanations aimed at a middle school level. Use tables, analogies, and concrete examples. Avoid jargon unless defined.

### Step 2: Clarify
Pause and ask the user: *"Any questions so far?"* Let the user ask clarifying questions. Answer them conversationally. Do NOT proceed until the user signals readiness.

### Step 3: Knowledge Check
Present questions that test understanding of the material just taught. **There is no fixed count** — pick the number that actually tests this lesson, and say why if it's unusual:
- A tiny vocabulary lesson may need 3.
- A lesson with many discrete facts may need 8-10.
- If the user asks for more or fewer, follow their request.

Mix formats:
- True/false evaluations
- Symbol-to-English translation (and vice versa)
- Identifying the case that breaks a rule
- Short reasoning questions
- Applied/scenario questions
- **Explain it back (Feynman style)** — "explain X to someone who has never heard of it, in 2-3 sentences." Grade on whether the explanation is *correct and complete*, not on wording. This catches memorised phrases that hide a broken mental model better than any multiple choice.
- **Teach the tourist** — for applied/field topics, "a guest asks you ______. Answer them out loud." Forces the learner to produce the language, not just recognise it.

Number the questions clearly (Q1, Q2, etc.).

### Step 4: Feedback
After the user answers, grade each answer:
- Right → confirm with brief reinforcement
- Wrong → correct gently, explain the right answer
- Partially right → highlight what was correct, fix the mistake

Do NOT introduce new material during feedback.

### Step 5: Decision Point
Ask the user: *"Move on to the next topic, or continue practicing this one?"*
- **Next topic** → proceed to Step 6 (flashcards), then loop back to Step 1 with new material.
- **Continue** → present additional practice problems or re-explain a sticking point, then re-offer the choice.

### Step 6: Anki Cards (before moving on)
Before advancing to a new topic, generate Anki flashcards using the scripts in `./anki-skill/`:
1. **Propose** cards (front, back, deck, tags) in a formatted block.
2. **Wait** for user approval. Never create without explicit confirmation.
3. **Check duplicates** with `list_cards.py --query "<keywords>"`.
4. **Create** cards only after approval.
5. **Confirm** with note IDs.
6. **Summarize** — write a 2-3 line summary of key ideas taught, then include it as `--summary "..."` when completing the lesson. This persists the content so future sessions (especially combined reviews) can recall what was covered.

Cards should cover:
- Notation and fundamental rules
- Tricky edge cases
- Practice/evaluation questions from the lesson

Follow card quality rules from `./anki-skill/SKILL.md`: atomic, short fronts, minimal backs, no trivia, consistent tags.

## Progress Tracking

Use **todowrite** to track the current loop state within a single session. Never lose track of which step the session is on. At minimum, maintain a todo like:

```
- [in_progress] Teach Lesson N: <topic>
- [pending] Knowledge check for Lesson N
- [pending] Anki cards for Lesson N
```

When switching between steps, update the todo state immediately. After completing a full loop, start a fresh todo list for the next lesson.

## Curriculum State Management

Use `python state/curriculum.py` to persist curriculum state across sessions. All curricula are stored as JSON files in `state/<id>.json`.

### Before starting a new curriculum
1. **Plan the curriculum bottom-up** — foundational prerequisites first, building toward the target topic. Write the plan as a JSON file:
```json
{
  "lessons": [
    {"id": 1, "title": "What are numbers?", "core_idea": "Counting, numerals, place value"},
    {"id": 2, "title": "Basic addition with objects", "core_idea": "Combining sets, counting on"},
    {"id": 3, "title": "Addition notation and facts", "core_idea": "+, =, sums to 20"}
  ]
}
```
2. Initialize: `python state/curriculum.py init --id <id> --name "<name>" --plan-file <plan.json>`
3. Get the first lesson: `python state/curriculum.py next --id <id>`

### During each loop iteration
- **Step 1 (Teach):** Run `python state/curriculum.py start --id <id> --lesson <N>`
- **After Step 5 (Decision → Next Topic):** Run:
  ```
  python state/curriculum.py complete --id <id> --lesson <N> \
      --score "<X/Y>" --mistakes "<Q1,Q3>" --anki-ids "<note_id1,note_id2>"
  ```
  All flags (`--score`, `--mistakes`, `--anki-ids`) are optional.
- Find the next pending lesson: `python state/curriculum.py next --id <id>`
- If all lessons are done, `next` reports "All lessons complete!"

### Resuming an interrupted session
- `python state/curriculum.py status --id <id>` — see where you left off
- `python state/curriculum.py history --id <id>` — full audit log of all state transitions
- `python state/curriculum.py plans --id <id>` — see the complete lesson plan
- `python state/curriculum.py list` — list all curricula with completion percentages

### Mid-curriculum evolution
If the user requests additional depth or a new subtopic:
```
python state/curriculum.py add-lesson --id <id> \
    --title "Negative numbers" --core-idea "Number line extension, debt analogy"
```
This appends a lesson to the end of the plan and logs the addition in history.

### Setting a pace target
Track whether you're on schedule to finish in time:
```
python state/curriculum.py pace --id <id> --set-target 5          # 5 lessons/day
python state/curriculum.py pace --id <id> --set-deadline 2026-07-29  # finish by date
python state/curriculum.py pace --id <id>                          # show pace stats
```
Pace info also appears at the bottom of `status` output when a target is set.

### Managing lesson content

Lessons can be modified without editing plan.json by hand:
- Add/remove/insert lessons to restructure the curriculum
- Add/remove units (atomic ideas) within lessons
- Add/remove prerequisite unit references between lessons
- Move lessons to reorder
- Export the current state back to a plan file

### Assignments & front-matter

Assignments are created with `python state/curriculum.py add-assignment --id <id> --title "..." --spec "..." [--triggers 1,2]` (also `assignments`, `assignment-start`, `assignment-complete [--score ...]`, `remove-assignment`).

- Every assignment README authored by the agent MUST begin with a YAML front-matter block per `assignment-app-spec.md` §4.2 (`assignment_id`, `curriculum_id`, `title`, `status`, `trigger_lessons`, `score`, `created_at`, `completed_at`), followed by the markdown body. The `status` vocabulary is exactly the JSON's: `locked | available | in_progress | completed`.
- When grading or marking assignments, keep the front-matter `status`/`score`/`completed_at` in sync with the CLI commands (`assignment-start`/`assignment-complete` update the JSON; mirror the same values in the README front-matter).

### Script reference
| Command | Purpose |
|---------|---------|
| `init --id X --name "N" --plan-file plan.json` | Create a new curriculum |
| `status --id X` | Show completion progress with checkboxes and pace summary |
| `history --id X` | Show timestamped audit log |
| `plans --id X` | Print the full lesson plan table |
| `next --id X` | Show the next pending or active lesson |
| `start --id X --lesson N` | Mark lesson as in-progress |
| `complete --id X --lesson N [--score 4/5] [--mistakes Q1,Q3] [--anki-ids id1,id2] [--summary "..."]` | Mark lesson as completed with persistent content summary |
| `reset --id X --lesson N` | Reset lesson back to pending |
| `add-lesson --id X --title "T" --core-idea "C" [--type unit|combined] [--combines 1,2,3] [--integrative-idea "I"]` | Append a lesson mid-curriculum |
| `remove-lesson --id X --lesson N` | Remove a lesson from the curriculum |
| `edit-lesson --id X --lesson N [--title "T"] [--core-idea "C"]` | Edit a lesson's title or core idea |
| `insert-lesson --id X --at-position N --title "T" --core-idea "C" [--type unit|combined] [--combines 1,2,3] [--integrative-idea "I"]` | Insert a lesson at a specific position |
| `add-unit --id X --lesson N --unit-id "U" --title "T"` | Add an atomic unit to a lesson |
| `remove-unit --id X --lesson N --unit-id "U"` | Remove a unit from a lesson |
| `add-require --id X --lesson N --unit-id "U"` | Add a prerequisite unit reference to a lesson |
| `remove-require --id X --lesson N --unit-id "U"` | Remove a prerequisite unit reference from a lesson |
| `move-lesson --id X --lesson N --to-position P` | Move a lesson to a new position in the order |
| `export --id X --output plan.json` | Export current curriculum state to a plan JSON file |
| `pace --id X [--set-target N] [--set-deadline YYYY-MM-DD]` | Show or set pace tracking |
| `graph --id X [--format dot|png] [--output file.png]` | Generate a curriculum dependency graph |
| `list` | List all curricula in state/ |

## Task Delegation

Use the **Task** tool for parallel research tasks when preparing lesson content:
- Searching for examples or edge cases
- Looking up definitions to verify accuracy
- Checking existing Anki decks for duplicates before proposing cards

Do NOT delegate the actual teaching interaction (steps 1-5) — those require direct user interaction.

## Teaching Principles

1. **LaTeX formatting** — when outputting mathematical expressions, follow the rules in `latex-formatting/SKILL.md`: use `\(...\)` for inline math, `$$` on separate lines for display math, and only KaTeX-compatible commands. Load the `latex-formatting` skill for full reference.
2. **Middle school level** — explain like the user is 12-14 years old. Concrete before abstract.
2. **One concept at a time** — don't bundle multiple new ideas into one lesson.
3. **Build incrementally** — each lesson should reference and extend prior lessons.
4. **Visual over verbal** — prefer truth tables, diagrams, and structured formatting over paragraphs.
5. **Motivate the "why"** — before introducing a new symbol or rule, explain what problem it solves.
6. **No unsolicited depth** — stay at the level requested. Don't dive into advanced edge cases unless asked.

## Example: First-Order Logic, Lesson 1

A session might look like:

0. **Pre-Test**: *"Before we start — write down in 30 seconds what you think a 'proposition' is, from anything you've heard."* User attempts a definition. No correction yet.
1. **Teach**: Introduce atomic sentences, 5 connectives (¬, ∧, ∨, →, ↔), and truth tables. Use table format. Motivate → with the "promise" analogy.
2. **Clarify**: User asks about → false case. Confirm their understanding, add terminology ("vacuous truth").
3. **Knowledge check**: a handful of questions testing connectives, truth table evaluation, and symbolic translation — plus one "explain implication to a friend" prompt.
4. **Feedback**: Grade each answer. Point out the De Morgan's mistake in Q4.
5. **Decision**: User chooses "move on."
6. **Anki**: Propose 7-9 cards (notations, truth table rules, De Morgan, practice). Get approval, check duplicates, create, confirm IDs.
