# Codex mapping

How [research](../SKILL.md) runs its workers and verifier in Codex. Untested: no research run has exercised this mapping yet.

Use Codex's native child agents, all workers started together. Prefer a read-only explorer role for repository sub-questions when one is available, and state the read-only boundary in every prompt even when the role enforces it.

Tiers:

- Cheap tier, for quick depth and plain lookups: the smallest model in the session's model list that can read files and follow tool instructions.
- Mid tier, for medium and very thorough depth and for the verifier: the session's default general model, at medium reasoning effort.

Never choose the top or most expensive model tier for a worker or the verifier. When the session cannot set a model per child, children run on the session's model; report the actual tier in the report's coverage section. If that model is the top tier, start no children: investigate inline and say so.

Without native child agents, investigate inline and run the verifier pass yourself, reporting the missing independent check as a limit.
