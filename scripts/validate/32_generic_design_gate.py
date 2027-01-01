# A generic mechanism needs the user's approval of its technical design. stay-in-scope owns the rule; every path that
# could read a request, a plan or a stand-in as approval points to it.
gate_link = "stay-in-scope/SKILL.md#generic-mechanisms-need-an-approved-design"
gate_contracts = {
    "stay-in-scope/SKILL.md": [
        "## Generic mechanisms need an approved design", "decides cases the user did not name",
        "**Matches:**", "**Omits:**", "**Examples:**", "**Failure modes:**", "**Acceptance criteria:**",
        "Approval of the scope, the outcome, a plan's effort level or the merge is not approval of the design",
        "a stand-in cannot give it", "make no edit that implements it",
        "The design approval below is separate and always asked for",
        "A request that names its cases is specific", "still runs end to end",
    ],
    "keep-it-simple/SKILL.md": [f"that decides cases the user did not name also needs [their approval of its design](../{gate_link})"],
    "create-plan/SKILL.md": [f"needs [approval of its design](../{gate_link})", "Its design is an answer from the user, so the task is never `trivial` or `small`"],
    "create-plan/references/autonomous.md": ["These stay with the user and never go to the stand-in", "approving the design of a generic mechanism"],
    "implement-plan/SKILL.md": [f"A generic mechanism in the plan still needs the user's [approval of its design](../{gate_link}) before the task that builds it",
                                "including the approved design of any generic mechanism it builds"],
    "execute-task-end-to-end/SKILL.md": [f"needs the user's explicit [approval of its technical design](../{gate_link}) before implementation",
                                         "No effort level or merge authority covers it"],
    "agent-swarm/graphs/task.yaml": ["the owner's explicit approval of that design", "and a stand-in never count as that approval",
                                     "only as that approval describes", "build nothing for it and report this task failed",
                                     "and cancel any implementation still running"],
}
for gate_file, gate_phrases in gate_contracts.items():
    gate_text = " ".join((skill_root / gate_file).read_text(encoding="utf-8").split())
    for gate_phrase in gate_phrases:
        if gate_phrase not in gate_text:
            raise SystemExit(f"{gate_file} is missing the generic design gate: {gate_phrase}")

# Every new session gets the rule from the startup hint, whichever skill it loads. Port 9 keeps the version check offline.
for gate_root in ("PLUGIN_ROOT", "CURSOR_PLUGIN_ROOT"):
    with tempfile.TemporaryDirectory() as temporary:
        gate_env = {k: v for k, v in os.environ.items() if k not in {"CURSOR_PLUGIN_ROOT", "PLUGIN_ROOT", "CLAUDE_PLUGIN_ROOT"}}
        gate_env |= {gate_root: str(plugin), "PLUGIN_DATA": temporary, "SRULIK_TOOLKIT_VERSION_URL": "http://127.0.0.1:9/"}
        gate_hint = subprocess.run([node, str(plugin / "hooks" / "check-version.js")], env=gate_env, capture_output=True, text=True, encoding="utf-8", timeout=30, check=True).stdout
        if "explicitly approved its technical design" not in gate_hint:
            raise SystemExit(f"startup hint is missing the generic design gate ({gate_root})")
