# execute-task-end-to-end triages size first, plan review converges, and the grill recommends the smallest fix.
# Run alone with python3 scripts/validate/30_task_triage.py
from pathlib import Path

triage_root = Path("plugins/srulik-toolkit/skills") if "__file__" in globals() else skill_root
triage_contracts = {
    "execute-task-end-to-end/SKILL.md": ["## Triage", "**small lane**", "skips research and the grill", "Everything else, and any doubt, takes the **full lane**",
                                         "follow-ups listed in the issue, not scope", "**budget**", "cut to the smallest fix of the reported symptom (recommended)",
                                         "Before dispatching each further node, compare the elapsed time", "not exactly `small` or `full` failed"],
    "create-plan/SKILL.md": ["The only exception is the small lane of `execute-task-end-to-end`'s triage"],
    "create-plan/references/autonomous.md": ["only `execute-task-end-to-end`'s small lane plans without this skill"],
    "agent-swarm/graphs/task.yaml": ["triage: kind: reasoning", 'when: triage.lane == "full"', "out: [lane, budget, notes]", "Put rare edge",
                                     "raise a new finding only if it is a blocker", "out: [clean, findings, followups, plan_file, hosted, tasks]",
                                     "List these follow-ups in the issue", "Carry these earlier follow-ups", "create-plan's template, skill handoff and grill gates do not apply",
                                     "List the plan's follow-ups"],
    "agent-swarm/references/graph-spec.md": ["exit with reason `skipped` when `when` conditions skipped every node of the round",
                                             "Only an `until` or `skipped` exit releases"],
    "create-plan/references/grilling.md": ["recommend the smallest option that fixes the reported symptom", "offer broader options as follow-ups"],
    "create-plan/references/quality-gates.md": ["blocker or major that stops the plan from meeting its agreed acceptance criteria",
                                                "Rare edge cases, hardening, and enhancements are follow-ups",
                                                "raise a new actionable comment only when it is a blocker"],
}
for triage_file, triage_phrases in triage_contracts.items():
    triage_text = " ".join((triage_root / triage_file).read_text(encoding="utf-8").split())
    for triage_phrase in triage_phrases:
        if triage_phrase not in triage_text:
            raise SystemExit(f"{triage_file} is missing task triage contract: {triage_phrase}")
