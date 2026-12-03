# Claude model notes

Skill cores stay provider-neutral. This file holds tuning that Anthropic measured on specific Claude models. Apply a section only when the running model is the one it names, and skip it otherwise, because the guidance was not tested on other models. Sources were read on 2026-12-03.

## Self-checks and verification steps

Claude Opus 5 verifies and corrects its own work without being told to. When a skill adds a separate verification pass, a re-check, or a verifier subagent on top of the skill's own acceptance checks, run that extra pass once and skip repeats, so the run does not spend tokens on checks the model already did. A skill's required acceptance evidence still applies. ([Opus 5: task scope and over-verification](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5#task-scope-and-over-verification))

## Subagent spawning

Claude Opus 5 delegates more readily than earlier models. Claude Fable 5.2 at high effort also uses subagents to review its own work. Delegate only large, independent, parallel tracks such as a wide multi-file investigation. Do work you can finish in a handful of tool calls yourself, and keep spawn counts low, because each subagent multiplies cost and time. ([Opus 5: controlling subagent spawning](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5#controlling-subagent-spawning), [Fable 5.2: set expectations for subagents](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2#set-expectations-for-subagents))

## Progress updates in long runs

Claude Fable 5.1 and 5.2 can go quiet through long runs of tool calls and may start without saying what they will do. When a person is following along, say in one line what you are about to do before the first tool call, give a one-line update every few tool calls, and close with a recap that stands on its own. Claude Opus 5 narrates readily, so keep its updates to moments when something important is found or the direction changes. ([Fable 5.2: keep users informed](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2#keep-users-informed-during-long-turns), [Opus 5: user-facing progress updates](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5#user-facing-progress-updates))

## Finishing long tasks

Claude Fable 5.2 and Claude Opus 5.5 sometimes end a turn with a summary that announces the next step, an offer to continue, or a list of decisions that block nothing. Put status notes in the same message as the next tool call and keep going while work the user asked for is still owed. Stop when nothing can move without the user or a protected resource. Confirmation for risky or irreversible actions still applies. ([Opus 5.5: unattended agentic runs](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5#unattended-agentic-runs), [Fable 5.2: finish the whole task](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2#finish-the-whole-task))

## Length of replies and documents

Claude Opus 5 writes longer replies and longer files than earlier Opus models, and lowering effort does not reliably shorten them. Keep replies focused, and match document length to what the task needs without filler sections or repeated summaries. ([Opus 5: response length](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5#response-length-and-verbosity), [Opus 5: written deliverable length](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5#written-deliverable-length))
