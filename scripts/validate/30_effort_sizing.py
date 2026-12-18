# create-plan picks an effort level and bounds plan review; execute-task-end-to-end inherits both through the plan.
# Run alone with python3 scripts/validate/30_task_triage.py
from pathlib import Path

sizing_root = Path("plugins/srulik-toolkit/skills") if "__file__" in globals() else skill_root
sizing_contracts = {
    "create-plan/SKILL.md": ["## Effort", "the lowest level whose conditions all hold", "When unsure between two levels, take the higher one",
                             "| `trivial` |", "| `small` |", "| `medium` |", "| `large` |", "At most two waves, on the open decisions only",
                             "At `trivial` and `small`, skip steps 2-7 and the full template", "never lower it to save time", "follow-ups, not scope",
                             "**budget** for every plan", "cut to the smallest fix of the reported symptom (recommended)",
                             "The grill is mandatory from the `medium` [effort level](#effort) up", "log it in `Answered on your behalf`"],
    "create-plan/references/autonomous.md": ["only the skill's effort level sets how much of the workflow runs"],
    "create-plan/references/grilling.md": ["recommend the smallest option that fixes the reported symptom", "offer broader options as follow-ups"],
    "create-plan/references/quality-gates.md": ["blocker or major that stops the plan from meeting its agreed acceptance criteria",
                                                "Rare edge cases, hardening, and enhancements are follow-ups",
                                                "raise a new actionable comment only when it is a blocker"],
    "execute-task-end-to-end/SKILL.md": ["[effort level](../create-plan/SKILL.md#effort)", "Carry the budget through the whole task"],
    "agent-swarm/graphs/task.yaml": ["size: kind: reasoning", "create-plan's Effort section says", "when: size.grill == true",
                                     "out: [effort, grill, budget, notes]", "at medium, after the second wave ask only blocker questions", "a positive whole number for every level", "Put rare edge", "raise a new finding only if it is a blocker",
                                     "out: [clean, findings, followups, plan_file, hosted, tasks]", "List these follow-ups in the issue",
                                     "Carry these earlier follow-ups", "List the plan's follow-ups"],
    "agent-swarm/references/graph-spec.md": ["exit with reason `skipped` when `when` conditions skipped every node of the round",
                                             "Only an `until` or `skipped` exit releases"],
}
for sizing_file, sizing_phrases in sizing_contracts.items():
    sizing_text = " ".join((sizing_root / sizing_file).read_text(encoding="utf-8").split())
    for sizing_phrase in sizing_phrases:
        if sizing_phrase not in sizing_text:
            raise SystemExit(f"{sizing_file} is missing effort sizing contract: {sizing_phrase}")
if "## Triage" in (sizing_root / "execute-task-end-to-end/SKILL.md").read_text(encoding="utf-8"):
    raise SystemExit("execute-task-end-to-end must take sizing from create-plan, not its own Triage section")
