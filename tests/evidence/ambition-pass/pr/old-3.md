1) TARGET
Executable invariants for this repo's code: the 36 Python and about 58 JS/MJS files in `scripts/`, `plugins/srulik-toolkit/{hooks,scripts}`, `tests/`. Each invariant gets a catalogue entry (claim, code location, evidence). Each one is then either:
- proved: exhaustively checked over a bounded model, or by a property test with a stated bound. Real formal proof (Z3, TLA+) only for small pure state machines or parsers, if any exist.
- refuted: a minimal counterexample, kept as a failing test, with a fix proposed as a separate change.

Skill markdown and docs are out of scope except as sources of stated contracts, such as version rules and validation rules. Nothing outside the repo is touched.

2) ACCEPTANCE
- Catalogue covers every in-scope file. Each file has a listed invariant or an explicit "none found".
- Every entry has a status of proved, refuted or unknown, with a reproducing command.
- Each refutation has a red test that fails on current `main`.
- Each proof or property check is shown to fail when its target code is deliberately mutated. This proves the check can detect a violation.
- The existing `validate.yml` checks still pass, and no production code changes.

3) GRILL WAVE 1
1. "Formally prove" means what here: SMT/TLA+ models, or bounded exhaustive and property tests? I recommend the second, with SMT only for small pure functions.
2. Are the Python and JS code the scope, or also the contracts in skill docs, such as version sync, manifest schema and hook protocol?
3. Is the output a report only, or also committed tests? I recommend a `tests/invariants/` suite plus the report.
4. Should refutations be fixed, or only reported? I recommend reporting only.
5. Are new dev dependencies (hypothesis, z3, fast-check) allowed? `CODING_STANDARDS.md` may forbid them. I recommend stdlib only unless it does.
6. Is there a depth cap, or should I prioritise hooks and validators first, since they gate merges?
7. Is a time or token budget set, and may I delegate to subagents?
