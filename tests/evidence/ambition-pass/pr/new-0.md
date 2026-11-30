1) **TARGET**
"Make this 100x faster" names no subject. The only measurable candidate in the repo is `scripts/validate.sh`, which runs the Python validators (`scripts/validate/run.py`, 3,006 lines across 25 parts) and the `claude plugin validate --strict` calls. I'm planning toward a measured 100x wall-clock reduction of that command on this checkout. That keeps your full target; it would only shrink with your approval. No baseline exists yet. The first plan task is to time `scripts/validate.sh` and `run.py` separately, and to time each of the 25 parts, to find what dominates.

2) **ACCEPTANCE**
- Baseline: median of N≥5 warm runs of `scripts/validate.sh`, recorded with the machine's load.
- Done: the same command has a median at or below baseline/100, measured the same way.
- Equivalence: every existing validation failure mode still fails. Each part gets one mutation check that is red before the change and still red after it. Those checks are the red proof for each claim. They also guard against "faster" coming from skipped checks, since the Python-run `scripts/test-*.js` tests would be the seam.
- Report the achieved ratio against 100x, with any remaining gap named.

3) **GRILL WAVE 1**
1. **Subject.** Is `scripts/validate.sh` the thing to speed up? Candidates are the CI pipeline, the `scripts/test-*.js` suites, or a skill's runtime behavior.
   - Recommended: `validate.sh`, since it is the only repo-wide command.
2. **Expected outcome.** What should be true when this is done, and why does speed matter? Examples are a pre-commit hook or a faster CI loop.
3. **Definition of Done.** What evidence proves it? For example: median wall-clock ≤ baseline/100 on a stated machine, with every mutation check still failing.
   - Recommended: that measure.
4. **Non-goals.** If a 100x measurement needs caching, parallelism, or dropping `claude plugin validate --strict` locally, is each allowed?
   - Recommended: caching and parallelism are allowed. Dropping a check is not.
