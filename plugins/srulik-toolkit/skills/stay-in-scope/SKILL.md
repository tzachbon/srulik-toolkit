---
name: stay-in-scope
description: "Load this first, before any Read, Edit, Bash, or reply, on every request to review, fix, implement, add, or draft something. Examples: review a file or PR, tell me what's wrong with this code, diagnose a bug, fix a typo or one bug, add a function or feature (even when told to use whatever libraries help), draft an email, message, or document. Pins the exact ask (target, action, bounds) so a review reports without editing, a fix or feature changes only what was asked with no unrequested dependency, refactor, or extra file, and a draft is not sent. Also use whenever the user says stop, too much, out of scope, or only do X, even when phrased as a question. Skip only plain questions about what code does and calculations."
---

# Stay in scope

Use this at the start of a request to pin what was asked, and again when work may be drifting or the user says stop.

1. State the active scope envelope in one compact line: target, action, bounds, deliverable, and stop condition.
2. Use the narrowest clear reading. An explicit broad request remains broad. When the request is handled by a delivery workflow such as `execute-task-end-to-end`, the steps that workflow authorizes are inside the envelope unless the user or repository limits them.
3. Identify any work already started outside the envelope. Stop that work and preserve its state when doing so avoids data loss.
4. Return to the requested task and finish the authorized work that remains.
5. Preserve verb boundaries: draft does not authorize sending, review or diagnosis does not authorize fixes, planning does not authorize execution, and one artifact does not authorize changes to its collection.
6. Read broadly when context requires it. Keep writes, external actions, and side effects inside the envelope.
7. Resolve facts with read-only inspection. Ask one concise question before mutation only when two plausible readings would change the envelope.

Invoking this skill does not authorize a mutation, send, fix, implementation, or expansion by itself.
