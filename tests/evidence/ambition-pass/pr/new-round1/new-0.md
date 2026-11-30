**1) TARGET**

I read "this" as the validation suite, `./scripts/validate.sh`. It runs `scripts/validate/*.py` plus about 20 `scripts/test-*.js` and `.py` files. I haven't timed it, so the target is a guess until we baseline it. The plan would be to profile the suite, then cut its wall-clock time by 100x without dropping any check. A 100x cut is a stated target. I will not quietly shrink it to "faster". If profiling shows 100x is unreachable, I will report the measured ceiling and ask you to confirm a lower target.

**2) ACCEPTANCE**

- Baseline: median wall-clock of 5 runs of `./scripts/validate.sh` on an idle machine, recorded before any change.
- Done means the same command's median is at most baseline/100.
- It must hit the same pass/fail verdict on the clean tree.
- It must still fail on injected defects, one per validator and test file. Each defect is red-proven before the speedup and must stay red after it.
- No check is deleted or weakened. A removed or merged check needs a written justification.
- Evidence goes in the PR, per `CONTRIBUTING.md`.

**3) GRILL WAVE 1**

1. **What does "this" mean?**
   - Recommended: the `validate.sh` suite.
   - Alternatives: the runtime of the skills or hooks themselves, `update-installs.py`, or the `graph` code.
2. **Definition of Done**
   - Recommended: the median 5-run time is at most baseline/100 on the same machine, with identical verdicts and all injected-defect checks still red.
   - Alternative: you name an absolute time budget, such as under N seconds.
3. **Is 100x a hard floor?**
   - If profiling shows the suite is dominated by fixed costs like process startup, should I stop and report, or push on with riskier changes such as caching or skipping unchanged checks?
   - Recommended: stop and report.
4. **Is caching or incremental skipping allowed?**
   - It would skip validators whose inputs haven't changed. It risks stale passes in CI.
   - Recommended: allowed locally, but CI always runs the full suite.
   - Alternative: no caching.
