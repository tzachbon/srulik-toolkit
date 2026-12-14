1) TARGET
Add property-based tests, using stdlib only, for the JS and Python utilities under `plugins/srulik-toolkit/scripts/` and `hooks/`. The repo has about 24 `fix` commits. Each one gets a regression property that fails on the pre-fix commit and passes on HEAD. Skill prose (SKILL.md) is out of scope, since a property test can't check it. Each property sits beside the existing `scripts/test-*.js` and `.py` tests and follows their style. I assume "bug we've ever fixed" means the git `fix:` history, not external issue trackers.

2) ACCEPTANCE
- A table maps every `fix` commit to one of: a property test, "not testable" with a reason, or "skipped, no code change".
- Each property is red on the parent of its fix commit (checked via `git worktree`) and green on HEAD.
- The generators use a seeded PRNG with a fixed seed, so a failure reproduces. Each property runs at least 200 cases.
- Existing tests still pass, and CODING_STANDARDS.md and CONTRIBUTING.md checks pass (version bump, evidence).
- No new dependency is added.

3) GRILL WAVE 1
1. Is "every bug" limited to the 24 `fix` commits, or does it include `feat` commits that quietly fixed bugs, and GitHub issues and PR comments?
2. Is stdlib-only with a hand-rolled seeded generator acceptable, or may I add `fast-check` and `hypothesis`? The repo has no package.json today.
3. Fixes that only changed skill markdown can't have a property test. Should I list them as "not testable", or write structural checks, such as frontmatter and link invariants, over all skills?
4. Is red-on-parent verification required for every property, or only for pure functions? Some old fixes may no longer run on their parent commit.
5. Should these run in CI, and should they stay under a fixed time budget, for example 30s in total?
6. Should the work be one PR, or one PR per area (graph, learn, hooks)?
7. Is one property per bug enough, or do you want shrinking and minimal counterexamples? Shrinking would mean writing my own shrinker.
