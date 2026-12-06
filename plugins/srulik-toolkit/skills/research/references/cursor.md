# Cursor mapping

How [research](../SKILL.md) runs its workers and verifier in Cursor. Untested: the Task tool's schema was inspected, but no research run has exercised this mapping yet.

Start each worker with the Task tool, all workers in one message so they run in parallel. Set `run_in_background: true` when other work can continue. Keep `environment` local.

| Role | `subagent_type` |
| --- | --- |
| Repository-only sub-question | `explore` |
| Sub-question needing internal sources, library docs, or the web | `generalPurpose` |
| Verifier | `generalPurpose` |

The `model` field accepts only the slugs the session lists as available subagent models. Choose the cheapest listed slug that fits the tier: a small fast model for quick depth and plain lookups, and the session's general model (`inherit`) for medium, very thorough, and the verifier. Never pick a top-tier slug for a worker or the verifier. When the list offers no cheaper slug, children inherit the parent's model; report the actual model in the report's coverage section. If the parent's model is the top tier, never use `inherit`: use a listed cheaper slug, or start no children, investigate inline, and say so.

The child does not see the conversation. Put the full brief from [briefs.md](../briefs.md), the sub-question, and the read-only boundary in its prompt.
