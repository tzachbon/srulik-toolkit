TARGET: Remove about 50% of the 349 tracked files, or of the lines, by deleting code, skills and tests that nothing depends on. Every remaining skill, hook, manifest and validator must behave as before. Candidates: the `scripts/test-graph*`, `test-mcporter-plugin*` and `graph-*` helpers, plus `scripts/validate/*` checks tied to them. Skills are not deletion candidates until the answers below are in.

ACCEPTANCE:
1. `scripts/validate.sh` passes before and after, with no check weakened or removed unless the thing it covered was also deleted.
2. A reference scan finds no dangling paths, imports, manifest entries or README mentions.
3. Each remaining skill is unchanged, and its `SKILL.md` frontmatter still validates.
4. A version bump is present per `CONTRIBUTING.md`, and `scripts/check-version-bump.sh` passes.
5. The count of deleted files and lines is reported against the 50% goal. Missing the goal is stated, not worked around.
6. Before deleting each item, a red-first check proves nothing live uses it. For example, a grep for references fails before the removal and passes after it.

GRILL WAVE 1:
1. Is "half" measured by file count, lines of code, or lines excluding docs and fixtures?
2. Which of the 26 skills are in use? Which can go? The `graph`, `mcporter-plugin` and `oh-my-pi` areas look like candidates. Are they shipped or still wanted?
3. Are the `scripts/test-*` files and `scripts/validate/*` checks fair game, or are they the safety net? Deleting a feature should delete its tests, but not other tests.
4. Which harnesses must stay supported: the Claude, Codex and Cursor manifests?
5. Must the installed plugin caches and the owner's other machines keep working? That affects `update-installs.py`, which `scripts/validate/17_update_installs.py` covers.
6. Should the half be deleted in a single PR or in steps? Is this PR separate from the dirty changes already in the tree (`M` files in git status)?
7. If safe deletion reaches only about 30%, do I stop there or go further and remove live behavior?
