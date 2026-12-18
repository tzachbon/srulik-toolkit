# Task triage and bounded plan review: evidence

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
The "before" side runs `scripts/fixtures/task-before-triage.yaml`, a frozen copy of `task.yaml` at `8f7ceaf`.

| | Before (`8f7ceaf`) | After |
| --- | --- | --- |
| Grill ran | yes | no (small lane: research, grill, reresearch skipped) |
| Plan-review rounds | 5, exit `max_rounds` | 1, exit `until` (edge cases go to `followups`) |
| `implement` / `pr` reached | no | yes |
| Run state | `blocked` | `done` |

A third walk has round 1 raise one real blocker.
The fix lands and round 2 exits `until`, with a prompt that carries the earlier findings and allows only new blockers.

Red checks:
- C55 against the old `task.yaml` fails with `after: no grill, code and a PR`.
- C48 (small-lane walk) and C56 (generic loop: all-skipped exits `skipped` and releases its consumers, a partial skip still exits `max_rounds`) both fail against the old `run.js`. The old engine never lets a skipped loop converge.

## Live triage (Claude Code 2.1.352, `claude -p --model sonnet`)

The fixture is a 4-file Starlette-style chat backend with the same bug: `save_message` runs only after the stream loop, and statuses live in memory.
Each run got the real `triage` prompt that `graph.js next` produced from this branch's `task.yaml`, with the plugin loaded through `--plugin-dir`.
Runs used `--strict-mcp-config`, `--setting-sources project` and no session persistence.

Prompts:
- Small: "Bug: when I switch to another chat while the assistant is replying, then come back, the assistant reply and its thinking statuses are gone. Fix it."
- Large: "Make replies survive switching chats: keep generating in the background, let the user re-attach to a live reply from any tab, and add a Stop button that kills the provider process tree for all 9 providers."

| Prompt | Runs | Lane | Budget | Cost per run | Time per run |
| --- | --- | --- | --- | --- | --- |
| Small | 4 completed, 3 timed out with no output | `small` 4/4 | 15-30 min | $0.04-0.06 | 37-55 s |
| Large | 3 | `full` 3/3 | 90 min | $0.04-0.14 | 38-57 s |

Every small-lane run named `app/chat.py:16-17` as the root cause, proposed a `try/finally` save of the partial reply and statuses, and gave the cancelled-generator test as the reproduction.
The 3 timeouts came from parallel cold starts on this Windows machine (exit 124 at 400-600 s, empty stdout). They are not counted as either lane.

Not run live: a full `execute-task-end-to-end` end-to-end on the fixture, and a real adversarial plan reviewer. The replay above uses fake reviewer answers, so it proves the graph routing and loop exits, not reviewer behavior.

## Validation

- `node scripts/test-graph.js`: all groups pass, including C48, C49, C55 and C56.
- `scripts/validate/30_task_triage.py` pins the triage, budget, severity, follow-up and grill phrases. A mutation (`max_rounds` phrase changed) failed as targeted.
- Locally on Windows, `./scripts/validate.sh` passes with `PYTHONUTF8=1`, except part 19, which hits `EPERM` creating a symlink. The same failure and the `test-skill-creator.py` encoding error reproduce on unmodified `main`. CI runs on Linux, macOS and Windows.
