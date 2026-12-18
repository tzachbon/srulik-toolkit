# create-plan sizes small fixes and bounds plan review; execute-task-end-to-end inherits both through the plan.
# Run alone with python3 scripts/validate/30_task_triage.py
from pathlib import Path

sizing_root = Path("plugins/srulik-toolkit/skills") if "__file__" in globals() else skill_root
sizing_contracts = {
    "create-plan/SKILL.md": ["## Small fixes", "**small fix**", "Any doubt makes it a full plan", "skips the research and grill loop (steps 2-7)",
                             "Plan review (step 10) checks it against that shape", "follow-ups, not scope", "**budget**",
                             "cut to the smallest fix of the reported symptom (recommended)", "The only exception is a [small fix](#small-fixes)",
                             "log it in `Answered on your behalf`"],
    "create-plan/references/autonomous.md": ["only a small fix, as the skill's Small fixes section defines it, takes the short plan"],
    "create-plan/references/grilling.md": ["recommend the smallest option that fixes the reported symptom", "offer broader options as follow-ups"],
    "create-plan/references/quality-gates.md": ["blocker or major that stops the plan from meeting its agreed acceptance criteria",
                                                "Rare edge cases, hardening, and enhancements are follow-ups",
                                                "raise a new actionable comment only when it is a blocker"],
    "execute-task-end-to-end/SKILL.md": ["[small-fix sizing](../create-plan/SKILL.md#small-fixes)", "Carry the budget through the whole task"],
    "agent-swarm/graphs/task.yaml": ["size: kind: reasoning", "create-plan's Small fixes section says", "when: size.small == false",
                                     "out: [small, budget, notes]", "a positive whole number for every size", "Put rare edge", "raise a new finding only if it is a blocker",
                                     "out: [clean, findings, followups, plan_file, hosted, tasks]", "List these follow-ups in the issue",
                                     "Carry these earlier follow-ups", "List the plan's follow-ups"],
    "agent-swarm/references/graph-spec.md": ["exit with reason `skipped` when `when` conditions skipped every node of the round",
                                             "Only an `until` or `skipped` exit releases"],
}
for sizing_file, sizing_phrases in sizing_contracts.items():
    sizing_text = " ".join((sizing_root / sizing_file).read_text(encoding="utf-8").split())
    for sizing_phrase in sizing_phrases:
        if sizing_phrase not in sizing_text:
            raise SystemExit(f"{sizing_file} is missing small-fix sizing contract: {sizing_phrase}")
if "## Triage" in (sizing_root / "execute-task-end-to-end/SKILL.md").read_text(encoding="utf-8"):
    raise SystemExit("execute-task-end-to-end must take sizing from create-plan, not its own Triage section")
