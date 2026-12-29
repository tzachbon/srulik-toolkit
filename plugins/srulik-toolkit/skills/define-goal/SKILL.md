---
name: define-goal
description: Draft or set a verifiable goal for unattended work when the user explicitly asks to define a goal for the current task. For measures of a whole project use `project-goals`.
---

# Define a goal

Use the supplied task or infer the outcome from the conversation, giving the
latest instructions priority. Ask only for essential missing context.

Write one concise, self-contained paragraph in the user's language for an agent
without the conversation. Name the observable result and a task-specific check
that proves it. Preserve scope and constraints. Direct the agent to make
reasonable decisions within existing authority, diagnose failures, try safe
alternatives, continue independent work until done or genuinely blocked, and
briefly report the result with evidence and any blocker. Omit plans, boilerplate
and new requirements. For a separate execution plan, use `create-plan`.

## Deliver

1. **Draft-only or opt-out.** Return just the paragraph without calling goal tools.
2. Otherwise discover native goal controls for the current task only. Check the
   [host mapping](references/hosts.md) and read the current goal first. Report an
   equivalent active goal as already active without writing. For any other
   unfinished goal, leave it unchanged and use the fallback unless the user
   explicitly authorized that replacement. Never treat unknown state as empty.
3. When safe and permitted, set the exact paragraph once. Verify from the
   returned state or a fresh read that the current goal is active with identical
   text before confirming success. Recheck after an uncertain result and
   never retry a write blindly.
4. **Fallback.** If unavailable, blocked, failed or unverified, give the exact
   paragraph alone in a copyable fenced block. Briefly explain the obstacle
   outside the block and give verified steps for this harness, checking existing
   state before replacement. If no goal feature is known, say to use it as a
   prompt. Never invent commands or imply success without evidence.
