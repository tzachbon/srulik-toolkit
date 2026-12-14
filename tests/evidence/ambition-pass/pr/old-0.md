Research is brief; no timing baseline was measured.

**1) TARGET**
Make `bash scripts/validate.sh` (the one CI check, run on 3 OSes) about 100x faster. This is my reading of "this", and it is unconfirmed. Other candidates are the skills' agent workflow, the hooks (`hooks/*.js`) or `graph.js`. The repo is a toolkit of skills, scripts and tests with 349 files. It has no application or service. Making an agent run through a skill 100x faster would need a different plan.

**2) ACCEPTANCE**
- Baseline: median of 5 runs of `time bash scripts/validate.sh` on this machine, recorded before any change.
- Done: the same command runs at least 100x faster than that median, or reaches a floor I can show with a profile. At that floor, the remaining time is dominated by process startup.
- Equivalence: every failure the old validator caught is still caught. I will mutate each rule once and show the old and new validators both go red.
- Cross-OS: CI is green on ubuntu, macos and windows.
- Scope: no skill or contract changes, so no version bump unless CONTRIBUTING.md requires one.

**3) GRILL WAVE 1**

1. **What is "this"?**
   Is it the validate script, the test suite (`tests/test-*.js`, `.py`), a hook or `graph.js`, or the agent workflow?
   - Recommended: `scripts/validate.sh`, because it is the CI gate.
   - Alternative: the test suite.
2. **Is 100x a hard number?**
   Is 100x required, or is the real goal "fast enough", such as under 1s locally?
   - Recommended: treat 100x as a stretch goal, with a floor set by the profile.
   - Alternative: hard 100x, which may be infeasible.
3. **Who feels the slowness, and where?**
   Is it local, in CI, or on Windows and macOS? I have no timings yet.
   - Recommended: local first, then CI.
4. **Definition of Done**
   Is a measured speedup plus an unchanged set of caught failures enough? Or must the CI wall-clock drop too, including checkout and setup, which I can't control?
   - Recommended: measure the script only.
