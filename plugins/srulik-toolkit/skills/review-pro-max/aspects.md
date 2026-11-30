# Aspects, assignment, and the disprove pass

This file holds the panel's aspect split, the disprove pass, and the aspect coverage report for [review-pro-max](SKILL.md). The nine aspects and their questions are in [code-reviewer.md](code-reviewer.md).

## Assign aspects to seats

Split the aspects in [code-reviewer.md](code-reviewer.md) across the panel. Every seat traces correctness on the changed paths as a shared baseline. Assign the other aspects as three groups: group A: security, error handling and silent failure, concurrency and state depth within aspect 1; group B: spec and project rules, API and compatibility, docs and comments; group C: tests, performance and resources, simplicity. Rotate the groups one seat each round, so a re-review gets another vendor's view of each group. Anchor the rotation on the first ledger round that recorded both the seat order and aspect groups, and count rounds from it; when no such round exists or the ledger is unavailable, deal as in round 1 and report the missing rotation as a coverage limit. With two seats, deal the groups round-robin. A fourth seat takes group A as a second look. When only one seat can run a full review, that seat covers all nine aspects, and the missing vendors are a coverage limit. When a seat fails or times out, rerun its groups on another seated vendor; if none can take them, cover them yourself and report a coverage limit. Finish reruns before the disprove pass. A lost group A pass is a coverage limit on the correctness row too, because its concurrency depth is part of aspect 1. A requested quick review gives its one reviewer all nine aspects.

## Disprove pass

After the panel returns, deduplicate candidates within each seat only, and note which candidates of different seats share a root cause; keep every seat's candidates through the disprove pass. Then launch one fresh skeptic per seat that returned critical, high, or medium candidates, on a vendor other than the seat that found them, and where another vendor is available, other than every seat that reported the same root cause. Choose a vendor eligible for all of that seat's candidates when one exists; otherwise group the seat's candidates by an eligible vendor and launch one skeptic per group, as many as needed, each given only its group's candidates, and when no vendor is eligible for a candidate, verify it yourself and report that candidate's disprove step as a coverage limit. Give it [skeptic.md](skeptic.md), the pinned state, the relevant requirements, and the critical, high, and medium candidates assigned to it. Start skeptics in parallel. Each returns `kept`, `refuted`, or `unsure` per candidate with code evidence. Before withdrawing a refuted candidate, confirm its cited evidence exists at the pinned state; then drop it and record it as `withdrawn`. Merge candidates that share a root cause only after their verdicts: the merged finding stays if any skeptic kept it, is withdrawn only if every skeptic refuted it, and otherwise is resolved against the code. Resolve an `unsure` candidate against the code yourself; one still unresolved is reported as an open question, not a blocker. Verify low candidates yourself, as step 4 of [SKILL.md](SKILL.md) describes. In a quick review, or when no other vendor is reachable, the orchestrator performs the disprove step itself and reports it as a coverage limit. A skeptic is not a panel seat and gets no score row; a skeptic failure leaves its candidates for you to verify and is a coverage limit.

## Aspect coverage

After the score table, add the aspect coverage table: one row per aspect from [code-reviewer.md](code-reviewer.md), its status, and the seats that covered it. A status is `findings`, `no findings`, `N/A: <reason>`, or `not covered`; `not covered` is a coverage limit, never a pass. Then give one line for the disprove pass: candidates sent, kept, refuted with their evidence, and unresolved questions.

```markdown
## Aspect coverage

| Aspect | Status | Covered by |
| --- | --- | --- |
| Correctness and state | no findings | all seats |
| Tests | findings (F2) | seat 3, group C |
| Performance and resources | not covered: seat 3 timed out and no seat could rerun it | none |

Disprove pass: 4 candidates, 3 kept, 1 refuted (F4: guarded at `src/x.ts:40`).
```
