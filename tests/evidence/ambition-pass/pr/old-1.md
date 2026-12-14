1) TARGET

Cut about 50% of tracked files (349 now) from the toolkit repo while `./scripts/validate.sh` still passes and no skill that ships today loses behavior. The measure is tracked files, with line count as a secondary check. Planned in this order, safest first:
- Evidence and fixtures: `tests/evidence/**`, which is screenshots and other proof artifacts.
- Duplicated or stale scripts and test fixtures.
- Skill reference files that no `SKILL.md` links to.
- Whole skills or subsystems only if you approve removing them. The graph subsystem (`plugins/srulik-toolkit/scripts/graph`, 12 files, plus 10+ `scripts/test-graph*` files) is the biggest candidate, but it is a feature.

2) ACCEPTANCE

- `./scripts/validate.sh` exits 0 before and after, with the same output apart from removed items.
- Every `SKILL.md` and README relative link resolves, and each skill's frontmatter name matches its directory.
- Both plugin manifests validate, and the version bump is done per `CONTRIBUTING.md` and `scripts/check-version-bump.sh`.
- `git ls-files | wc -l` is at most 175.
- A manifest of every deleted path, each with a reason, is attached to the PR.
- A reference check shows no remaining file mentions a deleted path.

3) GRILL WAVE 1

1. Does "half" mean files, lines or bytes? I assumed files.
2. Can I remove whole skills (for example `video-creation`, `ui-ux-review`, `skill-creator`) or the graph subsystem? Which skills must stay?
3. Is `tests/evidence/**` safe to delete, or does `AGENTS.md` or `CONTRIBUTING.md` require it in the repo? (The PR evidence rule may mean it must stay.)
4. Should `mcporter-plugin` stay? Should the Codex and Cursor manifests stay?
5. Is "without breaking" defined by `validate.sh` plus the installed-skill behavior, or are there external consumers (the owner's machines via `update-installs.py`) to protect?
6. If half isn't reachable without cutting features, should I stop short of 50% or cut features?
7. Do you want one PR or staged PRs?
