# How the toolkit fits together

Use only the skills that help with the current task. A common feature flow is:

```mermaid
flowchart LR
    A["Idea or repository"] --> B["to-project"]
    B --> C["create-plan"]
    C --> N["implement-plan"]
    N --> D["tdd"]
    D --> E["review-pro-max"]
    E --> I["create-pr"]
    I --> J["pr-babysit"]
    N -. "when work can split" .-> F["agent-swarm"]
    C -. "when scope drifts" .-> G["stay-in-scope"]
    C -. "smallest correct plan" .-> H["keep-it-simple"]
    N -. "smallest correct implementation" .-> H
    K["tour"] --> L["research"]
    K --> M["show-me"]
```

`execute-task-end-to-end` makes PR creation and verified readiness its primary
Definition of Done. A plan, local changes, PR creation, or green CI alone is
intermediate progress. The main agent owns monitoring and fixes; a read-only
child filters event batches. A routine, clear task carries merge authority by
default. A larger, research or design task gets it when you agree to the plan.
Your limits and the repository's always win, so "stop at the PR" ends the work at
`MERGE READY` with current-head evidence and monitoring stopped. With merge
authority, completion is verified `MERGED` and linked issue closure. The merge is
a deliberate step after required checks and reviews pass, never auto-merge. Pending checks, missing
approvals and inaccessible evidence remain incomplete. This workflow uses
`pr-babysit`'s parent/subagent ownership and overrides its standalone stop
conditions; it creates no separate top-level babysitter. It runs the whole task
as `agent-swarm`'s `task` graph, from the request onward, and keeps the graph's live
page open: effort sizing, research, grill rounds, plan-review rounds, the issue, implementation in
dependency order, the PR, review rounds until one confirms nothing new, babysitting,
merge and recap. When no hosted Git repository tracks the change, such as a fix to a server's live
configuration, the workflow skips the issue and PR and ends at `DONE`: the change
proven on its target, with a rollback path. Full end-to-end runtime behavior remains unverified.

A generic mechanism, such as a generalized filter or a blanket rule, waits for you
to approve its technical design: what it matches and omits, examples, failure modes
and acceptance criteria. Agreeing to the scope, a plan's effort level or the merge does not
approve the design, and an autonomous stand-in cannot. `stay-in-scope` holds the
rule, and the startup hint repeats it in every new Claude Code, Codex and Cursor
session. Oh My Pi runs no startup hooks, so there the rule comes from the skills.
A task that names its cases runs as usual.

`project-goals` records how a project and its parts are measured. `design-principles`
records the tradeoffs its owner has confirmed. Each keeps one page in the project.
`create-plan` reads the principles at every effort level and the goals from `medium`
up, and `research` checks new ideas against them.
`research` reads internal documents, tickets and chat without changing them. It may
run a small experiment in a scratch directory; its experiments never install anything
or touch production, shared systems or accounts.

`create-plan` picks an effort level first: `trivial`, `small`, `medium` or
`large`. It sets how much research, grilling and plan detail the task gets. A
small, well-understood bug gets no research or grill, only a short plan with a
reproduction, a red test and the smallest fix. A `medium` task gets scoped
research and at most two grill waves. Plan review counts only blockers and majors against the
acceptance criteria, later rounds verify earlier fixes, and edge cases become
follow-ups. When the grill or a review finds the task is larger, the research and grill for the
higher level run before the next draft, and approval keeps the highest level reached. The plan records a time budget; past it, `create-plan` and
`execute-task-end-to-end` ask whether to continue, cut to the smallest fix, or stop.
Cutting scope stays with you, even in autonomous mode.

Ask `create-plan` or `execute-task-end-to-end` to be autonomous and the grill
still runs in full, but a fresh stand-in subagent on the strongest available
model answers each wave as you would. It does not see the planner's preferred
option. It escalates low-confidence, hard-to-reverse decisions to you, and
authority, unverifiable checks and stalled reviews stay yours. The plan lists
every answer under `Answered on your behalf`. Only the Claude Code `create-plan`
path has been run live.

`create-plan` checks installed skills first. For every non-trivial plan, it runs
one external search per material discipline even when an installed skill covers
the work. Loading a discovered skill is optional, and installation remains a
separate execution step that requires your approval.

It also verifies prior art for every plan, including trivial plans: check internal
precedents and run a focused external search, then inspect relevant sources. Start
briefly; a credible lead that could change the decision triggers deeper research.
Plans record findings, reuse decisions, research depth, stopping reasons, and
evidence gaps separately from skill discovery.

Plans make intended impact and blast radius explicit, classify consequential
steps as one-way or two-way doors with recovery limits, and include a “What can
go wrong” assessment with detection, prevention, stop conditions, and recovery
linked to execution tasks. Low-risk plans keep these assessments brief.

Redact or generalize confidential terms before external skill discovery. Never
send secrets, private paths, proprietary requirements, customer names, or
internal identifiers; if safe generalization is not possible, mark Skill
discovery: `INCOMPLETE`.

`implement-plan` consumes an approved engineering plan with task IDs, dependencies,
owned paths, and acceptance checks. It uses child agents and isolated worktrees
when supported and useful, or executes ready tasks serially when they are not.
Dependencies advance only after verified integration. Final acceptance and review
cover the integrated outcome; publication requires the user's authorization.
It creates no scheduler and installs no execution framework.

Both skills repeat review and fixes until the latest complete review of the current
plan or implementation reports zero actionable comments. Optional suggestions may
remain; they do not authorize scope expansion. Unresolved blockers and incomplete
reviews are reported explicitly and never count as a clean pass.
`implement-plan` defaults to three review rounds; the user can set a different positive
whole-number cap. Failed attempts count, and fixes or resumes do not reset the
budget. At the cap without a clean verdict, stop, report incomplete with remaining
findings, and ask whether to continue. `create-plan` keeps reviewing past three
rounds without asking while each round fixes findings, and asks only when the loop
stalls or reaches a user-set cap. Until a complete review exists, each
attempt reviews the whole plan or change. Later rounds focus on changes since
the last complete review and unresolved findings while checking the full context
and wider effects; changes that invalidate prior coverage require another full
review.

Executor and reviewer selection uses script-provided scores for the actual
reasoning effort, task complexity and consequences, remaining usage, then cost.
There is no universal score cutoff; user model exclusions and task-specific score
floors still apply.

`create-pr`, `pr-babysit`, and `execute-task-end-to-end` rebase their own branch
onto the base and push it with `--force-with-lease`; they never force-push another
branch. `pr-babysit` triages old or inherited PRs (modernize, rework, or close)
before rebasing them, keeps contributor credit, labels comments it posts for you,
and declines review findings that would only grow the PR. `execute-task-end-to-end`
assumes nobody is watching: it proves each change with evidence from the session,
may run the app and browser checks without asking first, and asks blocking
questions through the host's question tool.

`create-pr` respects repository templates while explaining the changed behavior,
before/after evidence, whether recovery is a two-way or one-way door, and the
affected users, callers, or data. A small diagram is included when it helps review.

`to-project` now writes domain vocabulary to `GLOSSARY.md` in new projects.
Existing `CONTEXT.md` and `CONTEXT-MAP.md` remain supported. Capture and TDD
follow the project's selected vocabulary file; no existing project files are
renamed automatically. When both files exist, the glossary owns terms and context
retains background. Every `create-plan` grill checks the selected vocabulary and
schedules resolved terms and accepted ADRs as plan tasks, including creation of a
root `GLOSSARY.md` the first time a plan changes a repository without a vocabulary
file or instructed domain map. `retro` continues to propose evidence-backed improvements
for human review; a retrospective alone does not authorize environment changes.

`ui-ux-review` extracts review criteria from Next Level Builder’s UI UX Pro Max.
It maps every in-scope story and acceptance criterion to actual visual and
behavioral evidence, opens generated design images and implementation renders,
and checks reuse of the project's design system. It returns prioritized
findings with evidence, user impact, a small repair, and a verification step.
Missing visual or behavioral evidence makes coverage incomplete; passing code
checks cannot establish visual acceptance. Design-only reviews retain the
limits on unverified implementation behavior.
Design generation, search catalogs, and implementation tooling are not bundled.

`recap` explains session history. Explicitly invoke `handoff` to prepare compact,
redacted continuation notes in OS temporary storage, with artifact references,
authorization limits, and suggested skills. It returns a path and receiving
prompt without starting another agent. The receiver uses `refresh` to check
claims against current evidence, decide whether the work is still needed, and
close it out or continue.

`make-it-verifiable` names one check per claim and proves each check can go red.
`create-plan` runs its contract mode once the grill settles scope, in a scratch
copy outside the repository, and embeds the resulting verification contract in
the plan's acceptance criteria. `execute-task-end-to-end` runs its audit mode
before publishing the PR and again on the final diff before merging; a `blocked`
claim stops either step until the user accepts it by name. A new test at a code
seam goes to `tdd`, which owns the red-green loop there.

Reviews report a deleted or skipped test, a removed assertion, a loosened threshold
or a new suppression, unless the requested behavior requires it. `implement-plan`
reads the installed version and official documentation before it uses a dependency
API that is new to the repository. `create-plan` prefers slices that each deliver a
complete working path, riskiest ready slice first. Before a deploy or release,
`execute-task-end-to-end` records the last good version, the way back and what
triggers it, then checks the live target. `handoff` lists uncommitted work by file
name only, and `refresh` compares that list with `git status`.
