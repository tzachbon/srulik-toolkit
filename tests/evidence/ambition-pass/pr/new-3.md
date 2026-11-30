### 1) TARGET
Repo: Srulik Toolkit, a Markdown skill collection with JS/Python/shell glue. The glue is the graph engine (`scripts/graph*.js`), version and manifest sync, hooks, `update-installs.py`, and `check-version-bump.sh`. Plan to find each invariant the glue relies on without stating it. Examples: the version in `VERSION` equals the version in all three plugin manifests and the marketplace file, graph state transitions are acyclic, and each skill's frontmatter is valid. For each invariant, either:
- a machine-checked proof, or
- a minimized counterexample that reproduces as a failing test.

Non-glue prose (skill text) is out of scope for formal proof.

### 2) ACCEPTANCE
- A catalog lists every invariant with its source (`file:line`), a formal statement, and a status of proved, refuted, or unproved. Unproved entries state why.
- Every refuted invariant has a runnable failing check (red before any fix) that I confirmed.
- Every proved invariant has a checked artifact (exhaustive model check or SMT proof). Where a tool can't prove it, a property test counts as evidence only and is labelled that way.
- `scripts/validate.sh` still passes.
- No source edits except new check files.

### 3) GRILL WAVE 1
1. **Expected outcome and use**
   What do you do with the result? Options: fix the bugs found, harden CI with the new checks, or audit only.
   - Recommended: fix bugs found and add the checks to `scripts/validate/`.
2. **Definition of Done**
   Is a catalog plus red-proven counterexamples enough, or must every invariant have a proof? Recommended: every invariant gets a proof or a counterexample, and unprovable ones are explicitly flagged.
3. **Scope**
   Which code counts? Options: (a) the graph engine only, (b) all JS/Python/shell, (c) also the invariants that skill prose implies, such as ordering of steps and gates. Recommended: (a) plus the version and manifest sync. Say which parts of (b) and (c) you want.
4. **Tooling**
   May I add dev-only tools (z3 or TLA+/Alloy, hypothesis, fast-check)? Or stdlib only? Recommended: no new runtime dependency. Use Python stdlib exhaustive bounded checks, and allow z3 only if it's already installed.
