---
name: design-principles
description: Capture or update the few lasting tradeoff rules a project uses to make decisions, drawn from past choices and confirmed by its owner. Use when the user asks how decisions should be made here, wants agents to decide without asking each time, or overrules a choice for a reason that will come up again. Not for visual design, code style, or a single decision. For measures of success use `project-goals`.
---

# Design principles

Record how the owner chooses between reasonable options, so an agent can make the next similar choice the same way.

Keep one record per project. Use the place the repository already keeps principles, else `docs/design-principles.md`.

This skill reads history and writes that record. It does not authorize refactoring existing code to match a principle.

## What belongs

A principle settles a real choice between two defensible options, says what the project accepts losing, and should outlast the current implementation. "Prefer a failed import over a partial one, even if users must retry" qualifies. "Write clean code" does not, because nobody would choose the opposite.

Put other rules where they work better:

- a rule a tool can check: a lint, type, or test
- one hard-to-reverse decision: a decision record
- colors, layout, and components: the design system
- a number to reach: `project-goals`

## Capture

1. **Collect decisions.** Read decision records, reverted or declined changes, review discussions, guidance files, and the owner's corrections in this conversation. Note each choice, the option it beat, the reason, and the source. A choice with no stated reason is evidence of behavior, not of intent.
2. **Draft a few.** Group choices with the same reason. Write each as the preference, its cost, its sources, and a case where it does not apply. Prefer three strong principles to ten weak ones. Mark one backed by a single decision.
3. **Confirm with the owner.** Show each candidate with its evidence and ask whether it is a rule or only described those cases. Ask which wins when two conflict. Keep their wording. An unconfirmed candidate stays under `Proposed`, and agents must not treat it as settled.
4. **Try it.** Take a few past decisions that were not used for drafting and predict each from the record alone. Fix or drop a principle that predicts wrongly or fits both options. When history is too short, say the record is untested.

## Update

When the owner overrules a choice, ask whether the reason is general. If it is, revise the principle that misled the agent before adding a new one. Remove a principle the owner no longer holds.

## Use

An agent facing a choice cites the principle that decides it and proceeds within its existing authority. When two agreed principles conflict and their order is not recorded, it asks. When none applies, it uses its normal judgment and may note the choice as a candidate. A principle never overrides an instruction, a security rule, or an approval requirement.

## Done when

Every agreed principle has the owner's confirmation, a stated cost, and a source, and the record shows how it did on past decisions. Reply with the record's path, what changed, and the candidates awaiting an answer.
