# Gakkou

> Developer docs live in [`docs/`](docs/) — start with the
> [developer guide](docs/README.md), [creating an app](docs/creating-an-app.md),
> and [creating a practice question type](docs/creating-a-practice-question-type.md).

## Start a curriculum

```
"Teach me about <topic> using the educational loop skill."
```

The AI will:
1. Plan a bottom-up curriculum (foundational → target) and write it as a JSON plan file
2. Run `python state/curriculum.py init --id <topic> --name "..." --plan-file plan.json`
3. Walk you through each lesson using the 6-step loop (Teach → Clarify → Knowledge Check → Feedback → Decision → Anki Cards)
4. Persist progress via `curriculum.py start --lesson N` / `complete --lesson N`

## Resume later

```
"Continue my <topic> curriculum."
```

The AI reads `python state/curriculum.py status --id <topic>` to resume where you left off.
