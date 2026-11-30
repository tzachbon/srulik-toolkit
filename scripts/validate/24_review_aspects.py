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
        "group A: security, error handling and silent failure, concurrency and state",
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
        "## Not findings",
        "a problem the change did not introduce or worsen",
        "an issue a configured linter, type checker, or required check already reports",
    ],
    "skeptic.md": [
        "# Skeptic brief",
        "Try to refute each candidate",
        "`kept`, `refuted`, or `unsure`",
        "Do not add new findings",
    ],
    "references/t3-code.md": [
        "one `delegate_task` per skeptic with `role: \"review\"`",
        "a `clientRequestId` that includes the ledger folder name, round number, and `skeptic-<seat>`",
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
    if re.search(r"\b(?:Claude|Codex|Cursor|T3|Opus|GPT|Gemini|Grok)\b|t3_[a-z_]+|delegate_task", (rpa_dir / rpa_generic).read_text(encoding="utf-8")):
        raise SystemExit(f"review-pro-max {rpa_generic} must stay host-agnostic")
if "one fresh skeptic per seat" not in " ".join((root / "docs" / "reference.md").read_text(encoding="utf-8").split()):
    raise SystemExit("docs/reference.md must describe the review-pro-max disprove pass")
