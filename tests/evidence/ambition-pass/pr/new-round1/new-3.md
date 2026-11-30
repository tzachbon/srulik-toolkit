TARGET: Implicit invariants of the Srulik Toolkit repo (`/tmp/ambition-new`). It is mostly Markdown skills, Python validators in `scripts/validate/*`, `scripts/update-installs.py`, `scripts/check-version-bump.sh`, and the skill-creator scripts. Plan to (a) catalogue invariants the code relies on but never states or checks, (b) turn each into an executable property check, and (c) record each as proved, falsified with a counterexample, or unresolved.

"Formally prove" would mean bounded or exhaustive checks, or a model checker, over the small finite-state logic. That covers version parsing and bump rules, manifest and frontmatter consistency, and install-copy sync. It does not cover Markdown prose.

ACCEPTANCE:
- The catalogue lists each invariant with its source `file:line`, a one-line formal statement, and a status.
- Every invariant marked proved has a runnable check, with one red run on a seeded violation and one green run on the real repo. An invariant is proved only if the check is exhaustive over a stated bound, or the proof is mechanised in a tool the repo can run.
- Every invariant marked falsified has a minimal reproducing input.
- Nothing is edited outside a new check directory. Existing validators still pass.

GRILL WAVE 1:
1. **Scope**
   Which surfaces count: (a) Python and shell code only, (b) code plus manifest, version and frontmatter contracts, or (c) also the cross-skill rules in the Markdown prose?
   - Recommended: (b). Prose has no formal semantics.
2. **Proof standard**
   Is "formally proved" satisfied by (a) exhaustive or bounded property tests (stdlib, or Hypothesis if it is already installed), or (b) a solver or model checker such as Z3, TLA+ or Alloy, which would be a new dependency?
   - Recommended: (a). It adds no dependency. Use (b) only if a specific invariant needs it.
3. **Deliverable**
   Should the output be (a) a report only, (b) a report plus new checks in `scripts/validate/`, or (c) a report plus fixes for each counterexample?
   - Recommended: (b). Fixes are out of scope until you approve them.
4. **Done threshold**
   Is "all" a hard bar, or is a ranked, evidence-backed top-N acceptable?
   - Recommended: rank by blast radius and cap at about 20. Name what was excluded.
