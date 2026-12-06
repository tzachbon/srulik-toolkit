# Claude Code mapping

How [research](../SKILL.md) runs its workers and verifier in Claude Code.

## Children

Start each worker with the Agent tool, all workers in one message so they run in parallel. Set `run_in_background: true` when other work can continue.

| Role | `subagent_type` | `model` |
| --- | --- | --- |
| Repository-only sub-question | `Explore` | `sonnet` |
| Sub-question needing internal sources, library docs, or the web | `general-purpose` | `sonnet` |
| Verifier | `general-purpose` | `sonnet` |

The Agent tool's `model` field accepts only the aliases `sonnet`, `opus`, `haiku`, and `fable`; a full slug such as `claude-sonnet-5-5` fails validation before the child starts. No alias pins the cheap tier: `haiku` has resolved to Haiku 4.5 in some sessions. So in Claude Code every worker and the verifier use `sonnet`, at every depth.

Never pass `haiku`, `opus`, or `fable` for a worker or the verifier. State the read-only boundary in every prompt; `general-purpose` can write files. Report `sonnet` as the tier in the report's coverage section.

## Limits

A child's own MCP access follows the session's configuration. When a child reports that a source route is unavailable, record it as a gap; do not retry it on a stronger model.
