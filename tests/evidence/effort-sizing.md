# Effort sizing and bounded plan review: evidence

Base: `8f7ceaf` (1.45.0). Plugin version: 1.46.0.

## Incident

On 2026-12-18 a user reported a small UI bug: switching chats lost the assistant reply and its thinking statuses.
The cause was that Starlette cancels the streaming generator on disconnect, and the reply was saved only after a normal finish.
The fix was about 30 lines. `execute-task-end-to-end` still ran research, a grill, reresearch, draft and plan-review.
Plan review ran on `until: plan-review.clean == true`, and every round raised new rare edge cases: 17 findings, then 14.
The plan grew from 862 to 1220 lines and no code was written after several hours.

## Graph replay, before and after (`scripts/test-graph-task.js` C55)

Both graphs see the same scenario: 17, then 14 rare edge cases per round, none of which blocks the acceptance criteria.
The mocked reviewer classifies them differently on each side, as each graph's prompt asks.
Before, it reports them as actionable findings (`clean: false`), because the old prompt counts every actionable comment.
After, it reports them as `followups` (`clean: true`), because the new prompt counts only blockers and majors.
Those classifications drive the different loop exits.
So C55 proves that the graph routes and converges once the reviewer follows the new rule. It does not prove that a real reviewer follows it.
The "before" side runs `scripts/fixtures/task-before-sizing.yaml`, a frozen copy of `task.yaml` at `8f7ceaf`.

| | Before (`8f7ceaf`) | After |
| --- | --- | --- |
| Grill ran | yes | no (`small` effort: research, grill, reresearch skipped) |
| Plan-review rounds | 5, exit `max_rounds` | 1, exit `until` (edge cases go to `followups`) |
| `implement` / `pr` reached | no | yes |
| Run state | `blocked` | `done` |

A third walk has round 1 raise one real blocker.
The fix lands and round 2 exits `until`, with a prompt that carries the earlier findings and allows only new blockers.

Red checks:
- C55 against the old `task.yaml` fails with `after: no grill, code and a PR`.
- C48 (walks at `small` and `medium` effort) and C56 (generic loop: all-skipped exits `skipped` and releases its consumers, a partial skip still exits `max_rounds`) both fail against the old `run.js`. The old engine never lets a skipped loop converge.

## Live effort sizing (Claude Code 2.1.352, `claude -p --model sonnet`)

The fixture is a 4-file Starlette-style chat backend with the incident's bug: `save_message` runs only after the stream loop, and statuses live in memory.
Each run got the real `size` prompt that `graph.js next` produced from this branch's `task.yaml`, with the plugin loaded through `--plugin-dir`.
The prompt points the child at `create-plan`'s `## Effort` section.
Runs used `--strict-mcp-config`, `--setting-sources project` and no session persistence. There were two runs per prompt.

| Intended level | Prompt | Effort returned | `grill` | Budget | Cost per run | Time per run |
| --- | --- | --- | --- | --- | --- | --- |
| `trivial` | Reword the docstring at the top of `app/chat.py`. | trivial 2/2 | false | 5, 10 min | $0.05-0.08 | 45-73 s |
| `small` | The incident: switching chats loses the reply and its thinking statuses. | small 2/2 | false | 25 min | $0.02-0.06 | 39-40 s |
| `medium` | Add a regenerate-last-reply endpoint; decide with me whether the old reply is kept or deleted. | medium 2/2 | true | 45, 90 min | $0.04-0.06 | 34-45 s |
| `large` | Background generation, re-attach from any tab, process-tree Stop for 9 providers. | large 2/2 | true | 240 min | $0.03-0.07 | 48-51 s |

`grill` matched its rule (true exactly at `medium` and `large`) in all 8 runs, so the graph skipped research and the grill exactly when it should.

Standalone `create-plan` on the incident (`/srulik-toolkit:create-plan`, autonomous, same fixture): it picked `Level: small. Budget: 20 minutes`. It wrote a 47-line plan (symptom, root cause, smallest fix, red tests, acceptance, follow-ups) in 25 s for $0.07, with no grill. The incident's plan reached 1220 lines after several hours.

Earlier iterations used a two-way split, first in an `execute-task-end-to-end` Triage section and then in a create-plan `Small fixes` section. Both put the incident in the fast path every time: 4/4 and 3/3.
Those iterations surfaced one fix: large runs returned `budget: 0`, so every level now needs a positive budget.
Several runs timed out during parallel cold starts on this Windows machine and returned no output. They are not counted.

Not run live: a full `execute-task-end-to-end` end-to-end on the fixture, and a real adversarial plan reviewer. The replay above uses mocked reviewer answers, so it proves the graph routing and loop exits, not reviewer behavior.

## Validation

- `node scripts/test-graph.js`: all groups pass, including C48, C49, C55 and C56.
- `scripts/validate/30_effort_sizing.py` pins the four levels, budget, severity, follow-up and grill phrases, and fails if `execute-task-end-to-end` regains its own Triage section. Both mutations (a changed phrase, an added `## Triage`) failed as targeted.
- Locally on Windows, `./scripts/validate.sh` passes with `PYTHONUTF8=1`, except part 19, which hits `EPERM` creating a symlink. The same failure and the `test-skill-creator.py` encoding error reproduce on unmodified `main`. CI runs on Linux, macOS and Windows.
