---
name: stay-in-scope
description: "Load this first, before any Read, Edit, Bash, or reply, on every request to review, fix, implement, add, or draft something. Examples: review a file or PR, tell me what's wrong with this code, diagnose a bug, fix a typo or one bug, add a function or feature (even when told to use whatever libraries help), draft an email, message, or document, build a general filter, rule or classifier. Pins the exact ask (target, action, bounds) so a review reports without editing, a fix or feature changes only what was asked with no unrequested dependency, refactor, or extra file, a draft is not sent, and a generic mechanism waits for approval of its design. Also use before reporting work as blocked, and whenever the user says stop, too much, out of scope, or only do X, even when phrased as a question. Skip only plain questions about what code does and calculations."
---

# Stay in scope

Use this at the start of a request to pin what was asked, and again when work may be drifting or the user says stop.

1. State the active scope envelope in one compact line: target, action, bounds, deliverable, and stop condition.
   Separate the goal, the example and the implementation before proposing or delegating anything. An app, site, file or failure the user mentions to show a problem is evidence about the goal, so address the shared cause within the requested action and build nothing specific to the example unless they ask for it. If the goal itself is unclear and the readings would change the work, ask as step 7 says before editing.
2. Use the narrowest clear reading. An explicit broad request remains broad. When the request is handled by a delivery workflow such as `execute-task-end-to-end`, the steps that workflow authorizes are inside the envelope unless the user or repository limits them.
3. Identify any work already started outside the envelope. Stop that work and preserve its state when doing so avoids data loss.
4. Return to the requested task and finish the authorized work that remains.
5. Preserve verb boundaries: draft does not authorize sending, review or diagnosis does not authorize fixes, planning does not authorize execution, and one artifact does not authorize changes to its collection.
6. Read broadly when context requires it. Keep writes, external actions, and side effects inside the envelope.
7. Resolve facts with read-only inspection. To clarify scope, ask one concise question before mutation, and only when two plausible readings would change the envelope. The design approval below is separate and always asked for.

## Generic mechanisms need an approved design

A generic mechanism decides cases the user did not name: a generalized filter, a blanket classification or rule, a catch-all handler, a heuristic, a reusable framework. Before building one, or widening a specific fix into one, show its technical design:

- **Matches:** exactly what it acts on, and how it decides.
- **Omits:** what it leaves out, hides or drops, and what it deliberately does not cover.
- **Examples:** real cases it catches, cases it lets through, and the closest calls.
- **Failure modes:** what a wrong match or a miss costs, how anyone would notice, and how to undo it.
- **Acceptance criteria:** the checks that prove it does this and nothing more.

Then ask the user to approve that design, and make no edit that implements it until they explicitly do. Approval of the scope, the outcome, a plan's effort level or the merge is not approval of the design, and a stand-in cannot give it. A request that asks for the mechanism, even one that says to go ahead, came before the design, so it does not approve it either. An explicit approval of a design the user already saw, in this conversation or an earlier one, does count; if what the design matches or omits has changed since, ask again. When nobody can answer, deliver the design and the question.

A request that names its cases is specific, such as "hide messages from this address" or "fix this crash", and still runs end to end without this step. Solve the named cases only, and offer a general version as a follow-up. When a case is only an example of an existing shared action failing, repair that action. Restoring its intended behavior is not a new generic mechanism; changing what it is meant to match or omit is.

## Before calling work blocked

A report that says "blocked", including another agent's, is a claim and not proof that work cannot proceed. Read the original error or output yourself. If you do not have it, rerun the failed step now when that is safe, before you answer. Never rerun a step that a person declined. When the evidence shows a supported recovery, such as opening a new tab this task owns, try it within the authority you already have, then retry the step if repeating it is safe.

A real denial still stops that route: a permission refused by a person or an access policy, or a declined approval. Do not work around it with another flag, account or tool. Report its exact text and who can lift it.

Invoking this skill does not authorize a mutation, send, fix, implementation, or expansion by itself.
