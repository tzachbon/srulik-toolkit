# review-pro-max: aspect groups split across seats with a shared correctness
# baseline, and a cross-vendor disprove pass before reporting.
rpa_dir = skill_root / "review-pro-max"
rpa_contracts = {
    "SKILL.md": [
        "as [aspects.md](aspects.md) describes",
        "run the disprove pass in [aspects.md](aspects.md)",
        "one fresh skeptic per seat that returned critical, high, or medium candidates",
        "add the `## Aspect coverage` table",
        "each seat's aspect groups and each skeptic verdict",
        "read [delivery.md](delivery.md) and follow it",
    ],
    "aspects.md": [
        "Every seat traces correctness on the changed paths as a shared baseline",
        "group A: security, error handling and silent failure, concurrency and state depth within aspect 1",
        "group B: spec and project rules, API and compatibility, docs and comments",
        "group C: tests, performance and resources, simplicity",
        "Rotate the groups one seat each round",
        "With two seats, deal the groups round-robin",
        "A fourth seat takes group A as a second look",
        "rerun its groups on another seated vendor",
        "## Disprove pass",
        "one fresh skeptic per seat that returned critical, high, or medium candidates",
        "on a vendor other than the seat that found them",
        "`kept`, `refuted`, or `unsure`",
        "the orchestrator performs the disprove step itself and reports it as a coverage limit",
        "## Aspect coverage",
        "`findings`, `no findings`, `N/A: <reason>`, or `not covered`",
        "`not covered` is a coverage limit, never a pass",
        "A requested quick review gives its one reviewer all nine aspects",
        "When only one seat can run a full review, that seat covers all nine aspects",
        "Anchor the rotation on the first ledger round that recorded both the seat order and aspect groups",
        "deal as in round 1 and report the missing rotation as a coverage limit",
        "A lost group A pass is a coverage limit on the correctness row too",
        "deduplicate candidates within each seat only",
        "keep every seat's candidates through the disprove pass",
        "other than every seat that reported the same root cause",
        "Before withdrawing a refuted candidate, confirm its cited evidence exists at the pinned state",
        "Merge candidates that share a root cause only after their verdicts",
        "is withdrawn only if every skeptic refuted it",
        "one still unresolved is reported as an open question, not a blocker",
        "A skeptic is not a panel seat and gets no score row",
        "a skeptic failure leaves its candidates for you to verify and is a coverage limit",
        "Finish reruns before the disprove pass",
        "Choose a vendor eligible for all of that seat's candidates when one exists",
        "report that candidate's disprove step as a coverage limit",
        "launch one skeptic per group, as many as needed, each given only its group's candidates",
        "the critical, high, and medium candidates assigned to it",
    ],
    "delivery.md": [
        "Keep line-specific findings and their evidence in inline comments",
        "the complete review body is `LGTM`",
        "recheck the PR head, validate inline locations against the current diff",
    ],
    "code-reviewer.md": [
        "## Aspects",
        "Is there a concrete input or state that makes the changed code return a wrong result, corrupt state, or crash?",
        "Mark an assigned aspect `N/A` with a reason when the change does not touch it",
        "requirements, assigned aspects, assigned files",
        "Spec and project rules: Does the change violate a committed specification",
        "Error handling and silent failure: Can a failure on a changed path be swallowed",
        "Security: Can untrusted input reach a sink",
        "Tests: Is there changed behavior that no added or existing test would fail on",
        "API and compatibility: Does a caller, persisted format, configuration, migration, deployment, or public contract break",
        "Performance and resources: Does the change add a measurable cost on a hot path",
        "Simplicity: Could the same behavior ship with clearly less code",
        "Docs and comments: Does a changed comment, doc, message, or user-visible text now state something the code does not do",
        "Then give the aspect table: one row per assigned aspect",
        "## Not findings",
        "a problem the change did not introduce or worsen",
        "an issue a configured linter, type checker, or required check already reports",
    ],
    "skeptic.md": [
        "# Skeptic brief",
        "Try to refute each candidate",
        "`kept`, `refuted`, or `unsure`",
        "Do not add new findings",
        "a style or naming preference presented as a defect; a rule the code explicitly silences with a stated reason",
    ],
    "references/t3-code.md": [
        "one `delegate_task` per skeptic with `role: \"review\"`",
        "a `clientRequestId` that includes the ledger folder name, round number, and `skeptic-<seat>-<vendor>`",
        "on an instance whose model vendor differs from the finding seat's",
        "`rerun-<failed seat>`",
        "the seat's assigned aspect groups from [aspects.md](../aspects.md)",
        "finish the report once every seat has returned or failed and every skeptic of step 4 has returned or failed",
        "Put the pinned state, the relevant requirements, that seat's candidates assigned to this skeptic",
    ],
}
for rpa_relative, rpa_phrases in rpa_contracts.items():
    rpa_path = rpa_dir / rpa_relative
    if not rpa_path.is_file():
        raise SystemExit(f"review-pro-max {rpa_relative} is missing")
    rpa_text = " ".join(rpa_path.read_text(encoding="utf-8").split())
    for rpa_phrase in rpa_phrases:
        if rpa_phrase not in rpa_text:
            raise SystemExit(f"review-pro-max {rpa_relative} missing contract: {rpa_phrase}")
for rpa_generic in ["skeptic.md", "aspects.md", "delivery.md"]:
    if re.search(r"\b(?:Claude|Codex|Cursor|T3|Opus|GPT|Gemini|Grok)\b|t3_[a-z_]+|delegate_task|orchestrator_capabilities|\$TMPDIR|%TEMP%", (rpa_dir / rpa_generic).read_text(encoding="utf-8")):
        raise SystemExit(f"review-pro-max {rpa_generic} must stay host-agnostic")
if "one fresh skeptic per seat" not in " ".join((root / "docs" / "reference.md").read_text(encoding="utf-8").split()):
    raise SystemExit("docs/reference.md must describe the review-pro-max disprove pass")
