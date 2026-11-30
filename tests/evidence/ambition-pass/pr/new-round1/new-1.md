**1) TARGET**
Delete at least 50% of the repo's text lines (355 files; non-git checkout, so baseline is a `find`/`wc -l` count of tracked text files, excluding binary images). `bash scripts/validate.sh` must stay green. Deletions come from dead, duplicated or evidence-only content, not from weakening checks or shipped skill behavior. If evidence shows 50% can't be reached without breaking a requirement, I'll propose a smaller target openly and let you choose.

**2) ACCEPTANCE**
- Before and after line counts, same command, ratio ≥ 2x. Reported against the original target, with any gap.
- `bash scripts/validate.sh` and `git diff --check` pass before and after. Red proof per deleted claim: restore one deleted item in a scratch copy and confirm a check or reference-scan fails, otherwise the deletion is unverified.
- Zero dangling references. Every deleted path is absent from the remaining files (links, manifests, skill `SKILL.md` references).
- No agreed check is weakened or removed, unless you approve it.

**3) GRILL WAVE 1**

1. **"Half" measure.** Which counts as half: text lines, file count, or bytes including binary evidence under `tests/evidence/`?
   - Recommended: text lines. File count and bytes can be met by deleting the images, which are cheap to remove but hold few lines.
2. **Definition of "without breaking."** Is a green `validate.sh` enough, or must the installed plugin's skill behavior stay identical, with every skill still triggering and working?
   - Recommended: green `validate.sh` plus every skill listed in the startup hook still present and loadable.
3. **Protected areas.** May I delete whole skills (for example `video-creation`, `tour`, `to-project`), the `research/` and `docs/` directories, `tests/evidence/`, or the `mcporter-plugin` tests? Or are some of them off limits?
   - Recommended: delete evidence, docs and research first. Touch skills only if that falls short of the target.
4. **Authority and reversibility.** Edit in place with no git history here (not a git repo), or work in a scratch copy and hand back a patch?
   - Recommended: scratch copy plus a patch. The deletions are irreversible in place.
