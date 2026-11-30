1) TARGET

Every bug fix in this repo's history gets a property test that fails on the pre-fix code and passes on the fixed code. The history has 88 commits, about 25 of them `fix`. The plan covers all of them. A fix that can't be expressed as a property is reported with the reason. It isn't dropped silently.

Research so far:
- The repo has no property-testing library. The tests are plain scripts: `scripts/test-*.js`, `scripts/test-*.py` and `scripts/validate/`.
- A property test here means a generated-input invariant, built with `node:assert` and a seeded PRNG (stdlib first).
- Each test is confirmed red against the commit before the fix, per `make-it-verifiable`.
- Each test goes through the public interface (`tdd`).

2) ACCEPTANCE

- A ledger lists every fix commit with one outcome per row: a property test, an existing test already covering it, or not property-expressible with a reason.
- Every property test fails on the parent of its fix commit and passes on HEAD. Evidence is the recorded red and green runs.
- Tests are deterministic. Each uses a fixed seed and prints the seed on failure.
- The existing suite stays green.
- The version-bump and validation rules in `CONTRIBUTING.md` are met.

3) GRILL WAVE 1

1. **Definition of "bug we've ever fixed"**
   Which fixes count?
   - Recommended: all 25 `fix`-prefixed commits, plus any `feat` commit whose message says it fixes a bug.
   - Alternatives: the fixes in the last N months, or `fix(...)` only. Either one is a smaller target, so I'd need your explicit OK.

2. **Tooling**
   Which property-testing approach should I use?
   - Recommended: stay in stdlib, with a small seeded generator helper in the existing script style.
   - Alternatives: add `fast-check` or `hypothesis`. Either needs a stated constraint to justify a new dependency.

3. **Fixes that can't be properties**
   Some fixes are wording changes in skill prose or manifest edits. What should happen to them?
   - Recommended: a deterministic example check, or a documented "not property-expressible" row with its reason.
   - Alternatives: skip them silently.

4. **Delivery**
   How should the work ship?
   - Recommended: one PR, with the tests grouped by surface (graph, mcporter, validators).
   - Alternatives: one PR per fix, or one per surface.

On Definition of Done: I read "turn every bug into a property test" as covering all bugs and all red-to-green proof, but you haven't stated it explicitly. Please confirm the acceptance section above, or correct it.
