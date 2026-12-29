# Five workflow rules: reviews notice weakened checks, new dependency APIs are looked up, plans use thin slices,
# deploys name the way back, and local work survives a handoff. Run alone with python3 scripts/validate/33_workflow_gaps.py
from pathlib import Path

gaps_root = Path("plugins/srulik-toolkit/skills") if "__file__" in globals() else skill_root
gaps_contracts = {
    "review-pro-max/code-reviewer.md": [
        "Did the change delete or skip a test, remove an assertion, loosen a threshold, or add a suppression? Report it unless the requested behavior requires it",
        "a rule the code explicitly silences with a stated reason, unless this change added the suppression",
    ],
    "review-pro-max/skeptic.md": ["a rule the code explicitly silences with a stated reason, unless this change added the suppression"],
    "agent-swarm/graphs/task.yaml": [
        "Requested behavior: ${inputs.request} Review git diff",
        "For bugs, also report a deleted or skipped test, a removed assertion, a loosened threshold or a new suppression, unless the requested behavior requires it",
    ],
    "implement-plan/SKILL.md": [
        "When correctness depends on a dependency API this repository does not use yet, read the installed version and the official documentation for it before writing the call",
        "Return the documentation link, or mark the API unverified", "A rename or similar edit needs no lookup",
    ],
    "create-plan/SKILL.md": [
        "For a user-facing feature, prefer items that each deliver a complete working path over one item per layer",
        "Among items whose dependencies are met, put first the one most likely to invalidate the plan",
        "Neither preference overrides a real dependency or moves the check artifacts out of task 1",
    ],
    "execute-task-end-to-end/SKILL.md": [
        "Before a deploy or release, record the last good version, how to return to it, and the result that triggers the return",
        "Afterwards, check the live target itself", "A task that ends at the merge needs none of this", "treat a deploy or release as [Proof](#proof) describes",
    ],
    "handoff/SKILL.md": [
        "**Local work:** machine, checkout path, branch, modified and untracked file names, and the last check commands with their results",
        "List names only, never file contents or secrets",
    ],
    "refresh/SKILL.md": ["Compare recorded local work with `git status` in its checkout, or report it unreachable"],
}
for gaps_file, gaps_phrases in gaps_contracts.items():
    gaps_text = " ".join((gaps_root / gaps_file).read_text(encoding="utf-8").split())
    for gaps_phrase in gaps_phrases:
        if gaps_phrase not in gaps_text:
            raise SystemExit(f"{gaps_file} is missing workflow rule: {gaps_phrase}")
