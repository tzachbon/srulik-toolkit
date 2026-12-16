# Run alone with python3 scripts/validate/28_define_goal.py
from pathlib import Path
import re

goal_dir = Path("plugins/srulik-toolkit/skills/define-goal") if "__file__" in globals() else skill_root / "define-goal"
goal_core = " ".join((goal_dir / "SKILL.md").read_text(encoding="utf-8").split())
goal_hosts = " ".join((goal_dir / "references/hosts.md").read_text(encoding="utf-8").split())
for phrase in (
    "supplied task", "latest instructions", "only for essential missing context",
    "one concise, self-contained paragraph in the user's language",
    "observable result and a task-specific check", "Preserve scope and constraints",
    "reasonable decisions within existing authority", "try safe alternatives",
    "continue independent work until done or genuinely blocked", "evidence and any blocker",
    "Draft-only or opt-out", "without calling goal tools", "references/hosts.md",
    "current task only", "read the current goal first", "equivalent active goal",
    "leave it unchanged", "unless the user explicitly authorized that replacement",
    "Never treat unknown state as empty", "set the exact paragraph once",
    "active with identical text", "Recheck after an uncertain result",
    "never retry a write blindly", "alone in a copyable fenced block", "outside the block",
    "use it as a prompt", "Never invent commands",
):
    if phrase not in goal_core:
        raise SystemExit(f"define-goal missing contract: {phrase}")
if re.search(r"Codex|Claude|Cursor|\bT3\b|/goal\b|\b(?:create|get|set)_goal\b", goal_core):
    raise SystemExit("define-goal: move host-specific instructions to references/hosts.md")
for phrase in (
    "get_goal", "create_goal", "objective", "set_goal", "can replace", "/goal", "only if",
    "unlisted host, show the discovered mapping as untested and obtain confirmation before writing",
):
    if phrase not in goal_hosts:
        raise SystemExit(f"define-goal host mapping missing: {phrase}")
