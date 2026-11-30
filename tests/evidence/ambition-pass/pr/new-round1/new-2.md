1) TARGET

Add property-based tests, one per past bug fix, for the toolkit's code: `plugins/srulik-toolkit/scripts`, the hooks, and `scripts/`. Each test encodes the invariant the bug violated. It fails on the pre-fix behavior and passes on the current code.

Research so far:
- `/tmp/ambition-new` is not a git repo, so there is no commit history to mine. Bug fixes can only come from the changelog, `tests/evidence/`, `docs/`, `research/`, or a source you supply.
- `tests/` contains only an `evidence/` directory, with no test runner or property-test library.
- The toolkit's code is mostly skills (Markdown). Only the hooks and scripts can be property-tested.

2) ACCEPTANCE

- A ledger file lists every known bug, each marked `covered`, `not property-testable` (with the reason), or `source unavailable`.
- Every `covered` bug has one property test. Each test is shown red against a re-introduced pre-fix version, then green on current code.
- A single command runs all the property tests and passes. It has no new dependency unless you approve one.
- The shipped checks still pass: `CODING_STANDARDS.md` and `CONTRIBUTING.md` validation, plus a version bump if the contract requires one.

3) GRILL WAVE 1

1. Where does "every bug we've ever fixed" come from? Options: the upstream repo's history (I'd need a clone, since this copy has no `.git`), the changelog, `tests/evidence/`, or a list from you. Recommendation: you supply the clone or a link.
2. Which language and tooling should the tests use? `plugins/srulik-toolkit/scripts` and `hooks` may be Python or Node. Recommendation: stdlib plus a small seeded random generator, or an approved library such as Hypothesis or fast-check.
3. Do skill-instruction bugs count (wrong guidance in `SKILL.md`)? Recommendation: no. Only executable code gets property tests. Skill-text bugs go in the ledger as not property-testable.
4. Is it acceptable to mark some bugs not property-testable (UI, environment, race conditions)? Recommendation: yes, with the reason recorded in the ledger.
5. Where should the tests live: `tests/property/`, or next to each script? And should CI run them?
6. Is there a limit on the number of fixes or the age of fixes? Recommendation: first pass covers the last 12 months, and the rest follow in a second pass.
