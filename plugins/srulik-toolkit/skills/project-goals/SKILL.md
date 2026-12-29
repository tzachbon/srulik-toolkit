---
name: project-goals
description: Define or re-measure how a whole project and its main parts are judged successful, each with a measure, baseline, target and guardrail. Use when the user asks what success looks like, which metrics matter, how to tell that a subsystem works well, or whether the project is improving. For one task's finish line use `define-goal`. For the rules behind choices use `design-principles`.
---

# Project goals

Record how the project is judged, so later work can be checked against results instead of effort.

Keep one record per project. Use the place the repository already keeps goals, else `docs/project-goals.md`.

This skill reads, measures, and writes that record. It does not authorize the work that would reach a goal, new instrumentation, or a measurement that costs money, changes data, or loads production. List such a measure as `unmeasured` and say what it needs.

## Define

1. **Read first.** Use the README, design principles, history, tests, benchmarks, and existing reports to learn who the project serves, what its parts are, and which numbers it can already produce.
2. **Settle the outcome with the user.** Ask only what the evidence leaves open, with a recommended answer: what gets better for whom, which goal wins when two conflict, and what is deliberately not a goal. When nobody can answer, mark each inferred goal `proposed`.
3. **Choose the parts.** Take the few parts that can fail on their own and would hurt the outcome if they did. Leave out a part with no such link.
4. **Give each goal one row:**

| Goal | Measure and how to run it | Baseline (date, revision) | Target | Guardrail | Status |
| --- | --- | --- | --- | --- | --- |

   The measure reflects the user's result, not activity such as commits or features shipped. The guardrail is what must not get worse while the measure improves. Status is `agreed` or `proposed`.
5. **Measure now.** Run each measure and record what it returned. Repeat a noisy one and record the spread. Never fill a gap with an estimate; write `unmeasured`.
6. **Test the measure.** Name a change that should move it, and confirm with a known bad case or a scratch copy when that is cheap. Otherwise note that its sensitivity is unproven.

## Re-measure

When a record exists, run its measures again the same way. Show the old value, new value, target, and guardrail for each goal. Say which changes are within noise. Keep the earlier baseline. Change a goal or target only with the user's agreement.

## Done when

Every goal has a runnable measure with a recorded result or an `unmeasured` reason, a target, a guardrail, and a status. Reply with the record's path, the weakest or missing measure, and any goal awaiting agreement.

`define-goal` and `create-plan` can take a task's target from this record. `research` checks new ideas against it.
