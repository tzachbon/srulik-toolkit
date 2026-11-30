# Aspects, assignment, and the disprove pass

This file holds the panel's aspect split, the disprove pass, and the aspect coverage report for [review-pro-max](SKILL.md). The nine aspects and their questions are in [code-reviewer.md](code-reviewer.md).

## Assign aspects to seats

Split the aspects in [code-reviewer.md](code-reviewer.md) across the panel. Every seat traces correctness on the changed paths as a shared baseline. Assign the other aspects as three groups: group A: security, error handling and silent failure, concurrency and state; group B: spec and project rules, API and compatibility, docs and comments; group C: tests, performance and resources, simplicity. Rotate the groups one seat each round, in the seat order the ledger recorded for round 1, so a re-review gets another vendor's view of each group. With two seats, deal the groups round-robin. A fourth seat takes group A as a second look. When a seat fails or times out, rerun its groups on another seated vendor; if none can take them, cover them yourself and report a coverage limit. A requested quick review gives its one reviewer all nine aspects.

## Disprove pass

After the panel returns, deduplicate candidates by root cause, then launch one fresh skeptic per seat that returned critical, high, or medium candidates, on a vendor other than the seat that found them. Give it [skeptic.md](skeptic.md), the pinned state, the relevant requirements, and that seat's critical, high, and medium candidates. Start skeptics in parallel. Each returns `kept`, `refuted`, or `unsure` per candidate with code evidence. Drop a refuted candidate and record it as `withdrawn`; when two seats reported the same root cause, it stays if either skeptic kept it. Resolve an `unsure` candidate against the code yourself; one still unresolved is reported as an open question, not a blocker. Verify low candidates yourself, as step 4 describes. In a quick review, or when no other vendor is reachable, the orchestrator performs the disprove step itself and reports it as a coverage limit. A skeptic is not a panel seat and gets no score row; a skeptic failure leaves its candidates for you to verify and is a coverage limit.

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
