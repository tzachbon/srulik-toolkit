# Claude Code mapping

How [research](../SKILL.md) runs its workers and verifier in Claude Code.

## Children

Start each worker with the Agent tool, all workers in one message so they run in parallel. Set `run_in_background: true` when other work can continue.

| Role | `subagent_type` | `model` |
| --- | --- | --- |
| Repository-only sub-question | `Explore` | tier below |
| Sub-question needing internal sources, library docs, or the web | `general-purpose` | tier below |
| Verifier | `general-purpose` | `claude-sonnet-5-5` |

Tiers:

- Cheap tier, for quick depth and plain lookups: `claude-haiku-5-5`.
- Mid tier, for medium and very thorough depth: `claude-sonnet-5-5`.

Always pass the full model slug. Never pass the bare `haiku` alias, never run Haiku 4.5, and never run an Opus model for a worker or the verifier. State the read-only boundary in every prompt; `general-purpose` can write files.

## Limits

A child's own MCP access follows the session's configuration. When a child reports that a source route is unavailable, record it as a gap; do not retry it on a stronger model.
