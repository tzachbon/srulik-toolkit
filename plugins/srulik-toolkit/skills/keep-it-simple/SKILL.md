---
name: keep-it-simple
description: Choose the smallest correct plan or implementation for the active task. Use when planning or implementation should avoid overengineering and reduce complexity without dropping requirements.
---

# Keep it simple

Understand the affected flow before choosing a plan or change. Trace the current behavior from its public entry point to the observable result or side effect. Read the relevant code, tests, configuration, and contracts. State the current behavior, requested behavior, and narrowest change point before planning or implementation.

Choose the first option in this order that satisfies the request:

1. Use existing code or an existing public interface.
2. Delete duplication or change configuration.
3. Use the standard library, framework, or platform.
4. Use a dependency the project already has.
5. Add the minimum new code.
6. Add a dependency or abstraction only when a concrete constraint requires it or more than one current use needs it.

A generic filter, rule or other mechanism that decides cases the user did not name also needs [their approval of its design](../stay-in-scope/SKILL.md#generic-mechanisms-need-an-approved-design), however many uses it has.

During planning, remove work that does not advance a current requirement. Prefer existing interfaces and native capabilities, select the smallest approach that satisfies every requirement, and omit speculative phases, abstractions, adapters, options, and tasks.

During implementation, implement one default behavior for the active task. Follow the project's established patterns when they remain clear and fit the requested behavior. Do not add modes, flags, hooks, companion commands, generic frameworks, speculative extension points, or wrappers around a single simple call unless the request requires them.

Simplicity does not reduce the acceptance bar. Preserve requirements, requested behavior, security boundaries, accessibility, error handling, compatibility requirements, agreed tests, and acceptance evidence. If the task uses TDD, keep the agreed public-interface seam and complete one failing test followed by its minimum implementation for each behavior slice. Never skip, weaken, delete, or rewrite an agreed check to make the implementation pass.

After the change, remove code introduced by the task that has no current purpose. Run the smallest verification that proves the requested behavior and its constraints.

## Ambitious goals

Minimal applies to the means, never to the goal. Take the user's stated target at its stated size: "100x faster" means a measured 100x, "delete half the codebase without breaking anything" means half of the non-test source lines gone with every existing check still present and green, "every bug" means every bug the request names, drawn from all the evidence for it, such as fix history, open bug reports, and regression tests, and "all invariants" means a full enumeration with a proof or counterexample for each. Assume the target is reachable until evidence says otherwise, then find the simplest path to all of it. That path often deletes more than it adds.

Never shrink a goal silently. When evidence shows the full target is out of reach or would break a requirement, propose a smaller target openly: name the original target, the proposed one, and the evidence that changed it, then let the user choose. When you offer options, recommend the full target unless evidence already shows it unreachable; a cap, sample, top-N, or time window is a smaller target, not a first pass. Report the achieved result against the original target, with the remaining gap.

Ambition scales the requested goal; it never adds goals, and it never relaxes security, authorization scope, honest measurement, or an agreed check.
