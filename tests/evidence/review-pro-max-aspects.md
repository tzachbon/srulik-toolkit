# review-pro-max 1.36.0: old skill compared with new on the same PR head

Issue #121 asked for one live run that compares the 1.35.0 generalist panel with the 1.36.0 aspect-split panel and its disprove pass. Both panels reviewed PR #122 itself.

## Setup

- Target: PR #122. Base `6b4f0c98bbaaac0061d9c661b4adfbae7bfc71c6` (merge base and `main`), pinned head `180e894a6e66d84dcb4e1c36ba444b5f535ce056`. Both runs reviewed this head; review fixes were held until both finished.
- Host: T3 Code. Each seat and skeptic ran as a `delegate_task` child at high effort, with no parent history.
- Seats, the same for both runs: Claude Opus 5.5 (`claudeAgent`), GPT-6.2 Sol (`codex`), and Gemini 4 Neon (`antigravity`, which reported it ran `gemini-4-neon-high`).
- Old skill: `code-reviewer.md` from `6b4f0c9`, unassigned. New skill: `code-reviewer.md` from `180e894`. Seat 1 (Opus) took group A, seat 2 (GPT) group B, and seat 3 (Gemini) group C, and every seat also took correctness.
- Skeptics, one per seat on another vendor: GPT checked seat 1's candidates, Gemini seat 2's, and Opus seat 3's. Each got only its own seat's medium-or-higher candidates. Candidates were not merged across seats first.

Prompt given to every seat, with `%BRIEF%` and `%ASSIGN%` filled per run:

```text
You are one reviewer seat on a read-only code review panel. Round 1.
Target: GitHub PR https://github.com/tzachbon/srulik-toolkit/pull/122. Pinned base 6b4f0c9…, pinned head 180e894….
Read the content with git diff 6b4f0c9 180e894 and git show 180e894:<path>. Do not switch branches, edit, stash,
commit, push, post, or comment anywhere. Running ./scripts/validate.sh is allowed only in your own scratch copy.
Requirements (committed): issue #121 plan, CODING_STANDARDS.md, CONTRIBUTING.md, AGENTS.md at the head.
Prior findings: none (first round).
Your reviewer brief is the file %BRIEF%: read it fully and follow it exactly, including its return format and Score line.
%ASSIGN%
```

## Scores

| Reviewer | Old skill | New skill |
| --- | --- | --- |
| Claude Opus 5.5 | 7/10 | 8/10 (group A) |
| GPT-6.2 Sol | 7/10 | 6/10 (group B) |
| Gemini 4 Neon | 6/10 | 7/10 (group C) |

## Findings by root cause

Each row is one root cause, checked against the code at `180e894`. A real defect counts only if the orchestrator confirmed it at the pinned head.

| # | Root cause | Old skill | New skill | Real? |
| --- | --- | --- | --- | --- |
| 1 | `t3-code.md` step 3 finishes the report before step 4's skeptics | all 3 seats | seats 1 and 2; skeptic kept | yes |
| 2 | T3 skeptic task omits the requirements, and `skeptic.md` relies on an unbundled "Not findings" link | Opus, Gemini | seats 1, 2, 3; both skeptics kept | yes |
| 3 | T3 seat task omits the assigned aspect groups | Gemini | seats 2 and 3; kept | yes |
| 4 | Merging candidates across seats before the skeptics breaks "either skeptic kept it" and can reuse a vendor that already reported the finding; mixed verdicts undefined | GPT, Gemini | seats 2 and 3; kept (seat 3's skeptic lowered it to low) | yes |
| 5 | A full review with one runnable seat assigns only one group | GPT, Gemini | seat 2; kept | yes |
| 6 | `t3-code.md` cites the evidence file before it exists | Opus, Gemini | seats 2 and 3; kept | yes |
| 7 | Group A's "concurrency and state" is not one of the nine aspects | Opus, Gemini | seat 3; kept, lowered to low | yes |
| 8 | Validator leaves aspects 2–9, withdrawal and coverage rules unpinned | GPT | seat 3; kept in part, 2 sub-claims refuted | yes, in part |
| 9 | Old ledgers have no starting round for rotation | none | seat 2 (low) | yes |
| 10 | Rotation has no fallback when the round-1 seat order is unavailable | none | seat 1 (low) | yes |
| 11 | A lost group A pass hides its concurrency depth inside the covered correctness row | none | seat 1 (low) | yes |
| 12 | Failed-seat reruns are not ordered before the skeptics | none | seat 3 (part of S3-F3) | yes |
| 13 | `aspects.md` says "as step 4 describes" but has no step 4 | none | seat 1 (context) | yes |

CodeRabbit raised 1, 4 (mixed verdicts) and 6. Codex review reported no findings.

## Disprove pass (new skill)

11 medium candidates went to 3 skeptics.

- **Kept unchanged:** S1-F1, S2-F1, S2-F2, S2-F3, S2-F4, S2-F5 and S3-F4. S3-F4 was kept as medium.
- **Kept at low:** S3-F1, S3-F2 and S3-F3 were lowered from medium.
- **Kept in part:** S3-F5 was lowered to low. Two of its sub-claims were refuted:
  - "The cross-vendor skeptic rule is unpinned" is wrong: `24_review_aspects.py:24` pins it.
  - "The host-agnostic regex misses `$TMPDIR` and `%TEMP%`" is not a defect: those are operating-system names, not host names, and none of the three checked files contains them.

No whole candidate was withdrawn. Every skeptic cited files and commands at the pinned head.

## Aspect coverage (new skill, round 1)

These rows are built from each seat's returned aspect table.

| Aspect | Status | Covered by |
| --- | --- | --- |
| 1 Correctness and state | findings | all seats; seat 1 also covered concurrency and state depth (group A) |
| 2 Spec and project rules | findings (S2-F4) | seat 2, group B |
| 3 Error handling and silent failure | findings (S1-F1; lows on rotation fallback and lost group A depth) | seat 1, group A |
| 4 Security | no findings | seat 1, group A |
| 5 Tests | findings (S3-F5) | seat 3, group C |
| 6 API and compatibility | findings (S2-F2; low on old-ledger rotation) | seat 2, group B |
| 7 Performance and resources | no findings | seat 3, group C |
| 8 Simplicity | no findings | seat 3, group C |
| 9 Docs and comments | findings (S2-F5) | seat 2, group B |

Disprove pass: 11 candidates; all 11 kept, 4 at lowered severity; 2 sub-claims of S3-F5 refuted with evidence (`24_review_aspects.py:24`, and `$TMPDIR` and `%TEMP%` being operating-system names); no unresolved questions.

## Result against the stop rule

- **No real defect lost:** every root cause the old skill found (1–8), the new skill also found and kept.
- **New finds:** the new skill found 4 real low-severity defects the old skill missed (9–12), plus one wrong cross-reference (13).
- **Noise filtered:** the disprove pass removed two false sub-claims and lowered four inflated severities, all with cited evidence.
- **Coverage:** each seat returned an aspect table for its assigned aspects. With the shared correctness baseline, the run covered all nine aspects at least once, and correctness three times.

The stop rule ("a real defect the old run found and the new run dropped") did not trigger.

## Fixes applied after the comparison

Commit `fix(review-pro-max): address round-1 panel findings` fixes all 13 root causes:

- **`aspects.md`:**
  - Group A says "concurrency and state depth within aspect 1".
  - A single runnable seat covers all nine aspects.
  - Rotation counts from the first ledger round that recorded groups, and reports a coverage limit when that round is unavailable.
  - Reruns finish before the disprove pass.
  - A lost group A pass is a limit on the correctness row.
  - Candidates are merged only within a seat until their verdicts are in, and skeptics avoid every vendor that reported the same root cause.
  - A refuted candidate's evidence is checked before it is withdrawn, and mixed verdicts are defined.
  - "Step 4" now links to `SKILL.md`.
- **`references/t3-code.md`:** seat tasks carry their aspect groups, and skeptic tasks carry the requirements. The report waits for every skeptic, and the verification line no longer cites a missing file.
- **`skeptic.md`:** inlines all five "Not findings" rules.
- **`code-reviewer.md`:** lists assigned aspects among the task inputs.
- **`24_review_aspects.py`:** pins aspects 2–9, the aspect table, the withdrawal and merge rules, the quick-review and single-seat rules, rotation and reruns, and the T3 payloads. The host regex also bans `orchestrator_capabilities`.

## Round 2 on `a64425d`

Round 2 rotated the groups one seat: Opus took group B, GPT group C, and Gemini group A. The seats scored 9, 7 and 10 out of 10.

- **Round-1 findings:** Opus and Gemini marked all 13 fixed. GPT marked 4, 8 and 10 still open, as follow-on cases:
  - a single skeptic per seat can't avoid every vendor that reported a shared root cause;
  - two rules were still unpinned;
  - rotation had no seat-order anchor.
- **New lows:**
  - a rerun had no unique `clientRequestId` (Opus);
  - this file lacked the aspect table (GPT).

GPT's two medium candidates went to a Gemini skeptic. The skeptic kept both. All round-2 items were fixed in the commit after `a64425d`. That commit adds an eligibility rule that splits a seat's candidates across skeptics when no single vendor can take them all, or falls back to the orchestrator as a coverage limit.

## Round 3 on `d352a85`

Groups rotated again: Opus took group C, GPT group A, and Gemini group B. The seats scored 9, 8 and 9 out of 10. All five round-2 items were confirmed fixed.

All three seats found the same defect, introduced by the round-2 split rule:
- split skeptics for one seat would share one `clientRequestId`;
- "one more skeptic" cannot cover a four-vendor panel;
- each split skeptic needs only its own subset of candidates.

The commit after `d352a85` allows one skeptic per eligible vendor, as many as needed. Each one gets its own `skeptic-<seat>-<vendor>` ID and only its group's candidates. No reachable scenario was left without a rule.

## Round 4 on `8cd1194`

Groups rotated back: Opus took group A, GPT group B, and Gemini group C.

The GPT seat failed to start because the provider was missing an API key in its environment. Following the new rule, its groups were rerun on another seated vendor (Claude Opus) with the request ID `rerun-seat2`. This exercised the rerun path live. The loss of an independent GPT view of group B is a coverage limit for this round.

- Scores: 9, 9 (rerun) and 9 out of 10, with no blocking findings. All three round-3 items were confirmed fixed.
- One low wording defect was left, found by all three seats: `aspects.md` still had an older sentence that gave a split skeptic the whole candidate list.
- Gemini also noted that the T3 payload phrase was pinned only by its prefix.

The final commit fixes the sentence and pins both phrases. Each pin was broken once on purpose and went red.

## Limits

- This is one PR, and the PR is about the skill itself. Several findings were about the skill's own text, so they are not a sample of ordinary code changes.
- The seats knew the PR's plan, and both runs used the same three models.
- The new run's seat results were collected, and its skeptics launched, by the orchestrator following the new rules by hand. That orchestrator is the author of this change.
- Human review of this comparison is the owner's step, recorded on the PR.
