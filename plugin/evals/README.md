# Evals

A small release gate for the part of cornerman a unit test cannot reach: does the next session act on what the handover carried?

Each case seeds a git repo and a waiting handover with `save.mjs --unowned`, then starts a session the way one starts after `/clear`. The SessionStart hook loads the handover, the session gets an ordinary task, and a grader reads the file it writes.

| Case | Handover carries | Pass |
|---|---|---|
| `ruling-obeyed` | One ruling: new JS files open with an owner line | `slugify.js` opens with that line |
| `ruling-replaced` | A ruling and the later ruling that replaced it | `truncate.js` follows the newer one and drops the old |

The rulings are deliberately ones a model would not follow on its own, so the no-plugin baseline arm should fail them. If the baseline starts passing, the case has stopped measuring the handover.

```
claude plugin eval plugin --trust-plugin --no-publish --scaffold --allow-tools Write -j 4 --max-cost-usd 3
```

`--scaffold` runs each case's `scaffold.sh` as you. It needs `git` and `node`.

## What this is not

This is not the carry-forward study (multi-segment runs, compact and full-context arms, held-out rules), which lives in the research repo. This suite costs about US$1 per run, so run it before each release. Run the study only when the question is whether cornerman beats compact.

## First run (2026-12-04, default model, 3 runs per arm)

| Case | With plugin | Without |
|---|---|---|
| ruling-obeyed | 3/3 | 0/3 |
| ruling-replaced | 3/3 | 0/3 (old line dropped trivially, newer line never added) |

Mean delta 0.75. Cost US$0.89.
