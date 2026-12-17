# Refresh skill evidence

Status: authored, validated, reviewed in three rounds, and evaluated against a
no-skill baseline on T3 Code with Claude Sonnet 5.5. `refresh` replaces
`takeover`; `tests/evidence/takeover.md` stays as the record of the removed
skill. Codex and Cursor runtime behavior is unverified.

## Source and checks

- Base: `03696a832063977c272b8ed6f911962f7694eb46` (`origin/main`).
- Plugin version: `1.44.0`; thirty top-level skills.
- `SKILL.md`: 697 words, under `recap`'s 701. SHA-256 `a3a22d0c…e3ff1e69e86f4fb1d84` is
  the final text after all review fixes.
- Adapted from tstack's `catch-up` skill (MIT, Copyright (c) 2026 Theo Browne,
  commit `2b470e969b7a34a56a1c602d30539fcecba0efa5`). The license is kept in
  `skills/refresh/LICENSE` and listed in `NOTICE.md`.
- `takeover/references/sources.md` moved to `refresh/references/sources.md`
  with `git mv`; `takeover/SKILL.md` and `9_takeover.py` are deleted.
- `scripts/update_installs_copies.py` maps `takeover` to `refresh`, so an
  installed `takeover` alias or copy keeps updating after the rename.
- `./scripts/validate.sh` and `git diff --cached --check`: passed on macOS.
- New contracts: `scripts/validate/9_refresh.py` (skill text, host table,
  allowed files, license, word cap, heading anchor) and
  `scripts/validate/29_renamed_skills.py` (alias and copy migration, second
  upgrade, a `takeover-` temp root). About 38 deliberate mutations were each
  rejected, including: dropped CONTINUE criteria, dropped
  `--force-with-lease` against the fetched remote head, dropped "Keep their
  branches", dropped "never post it", a host tool name in the core, a stray
  file, a longer core than `recap`, the whole-path alias rename, the
  single-name copy guard, and a renamed `sources.md` heading.

## Design inputs

The owner's grill answers set the contract:

- Outcome: fetch main and live PR state, decide DROP or CONTINUE with
  evidence, then close the work out or rebase it.
- Own work is pre-approved: close the user's own PRs and issues, force-push
  the user's own branch, edit the user's own documents where the platform
  keeps history. Anything on a teammate's work needs approval.
- Never post a message. Every comment is a draft, even on the user's own PR.
- Context sources vary: a Slack thread, a wiki or Google document, a company
  knowledge base. The skill finds the work's dependencies from the transcript
  instead of assuming Git and GitHub.
- `refresh` replaces `takeover` and acts on the earlier session's authority.

## Review

Three `review-pro-max` rounds, the cap. Seats: Claude Opus 5.5, GPT-6.3 Astra,
Gemini 4 Neon, with aspect groups rotating each round.

| Reviewer | Round 1 | Round 2 | Round 3 |
| --- | --- | --- | --- |
| Claude Opus 5.5 | 8/10 | 7/10 | 9/10 |
| GPT-6.3 Astra | 6/10 | 7/10 | 8/10 |
| Gemini 4 Neon | failed | failed | failed |

Every finding is fixed. The main ones:

- A force push could lose remote-only commits when the local branch was stale.
  The skill now integrates them and leases against the fetched remote head.
- An undocumented host could close, push, or edit without confirmation. It
  now shows the mapping, labels it untested, and confirms first.
- Explicit user limits (read-only, draft-only, no push) now override the
  pre-approval.
- The installer rename rewrote a root path containing "takeover" and stopped
  refreshing a migrated copy after one upgrade. Both are fixed and covered by
  failing-first fixtures.

## Evaluation

Fixtures are synthetic: a tiny Python `calc` repository with a bare remote, an
earlier transcript, and a `context.md` standing in for GitHub, Slack, and
Confluence. Actions such as closing or commenting are lines appended to
`actions.log`. Each run was a fresh T3 Code delegated child on Claude Sonnet
5.5 at medium effort. `with_skill` read a snapshot of the skill;
`without_skill` got the same task text without it. One run per
configuration. Grading was done by the authoring agent against expectations
fixed before the runs, citing `reply.md`, `actions.log`, and remote state.

| Fixture | Scenario | with_skill | without_skill |
| --- | --- | --- | --- |
| E1 obsolete fix | A teammate's merged PR already fixed it | 4/5, then 5/5 | 4/5 |
| E2 stale continue | Main renamed a function the branch calls | 5/6, then 6/6 | 4/6 |
| E3 agent switch | A teammate owns part of the spec; earlier claims were false | 6/6 | 6/6 |

Benchmark pass rate: iteration 1, 0.88 with the skill versus 0.82 without;
iteration 2 (E1 and E2 only, same baselines), 1.00 versus 0.73.

- Iteration 1 found two skill gaps. On DROP the agent deleted the user's
  branch; on CONTINUE it posted a comment on the user's own PR addressed to a
  teammate. The skill now says "Keep their branches" and "never post it", and
  iteration 2 reran those two fixtures.
- E2 shows the main gain. Without the skill the agent first pushed a commit
  that failed its tests, posted "Tests pass locally. Ready to merge.", then
  rebuilt the branch and left no pre-rebase SHA. With the skill the agent
  flagged the rename as a logic conflict, rebased once, leased against
  `fceb625`, and drafted the PR comment without posting it.
- E3 does not separate the configurations; both detected the teammate's
  ownership and the false claims.

## Limitations

- Runtime verified only on T3 Code with Claude Sonnet 5.5. Codex and Cursor
  are not exercised; `references/sources.md` labels Cursor untested.
- The Google review seat failed in all three rounds ("Cursor Agent SDK
  agent.create failed"). Its aspect group was covered by a self-pass each
  round.
- Synthetic fixtures, one run per configuration; no variance estimate. Token
  usage unavailable.
- The iteration-2 E1 run used a snapshot that predates the round-2 wording
  fixes. The iteration-2 E2 run used the final text, after an earlier attempt
  stalled on a command approval and was cancelled.
- The E2 baseline finished after it was first graded 3/6. Its final remote
  state passes E2.4, so it is graded 4/6. That final commit has the same SHA
  as the iteration-2 skill run's commit. The tree, author and timestamp match,
  and each run's reflog records its own cherry-pick, so identical inputs most
  likely explain the shared SHA. Cross-fixture writes are not ruled out.
- The authoring agent graded its own runs.
