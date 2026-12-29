# research: trigger phrases, capped parallel workers on cheap tiers, internal and
# external sources through read-only routes, a verifier pass, past-research
# search, and a dated report in or out of a repository.
rs_dir = skill_root / "research"
rs_contracts = {
    "SKILL.md": [
        "Start this before searching or answering yourself whenever a question needs evidence you do not already have",
        '"how does X work", "why does X" or "where is X" questions that span more than a few files',
        "comparing options, choosing a tool or library, or best-practice questions",
        "the evidence step before create-plan, a bug diagnosis or a new feature",
        "any external fact you would otherwise guess or recall, such as an API limit, a version or an internal doc",
        "## Check past research first",
        "the `research/` folder at the repository root and the `research/` folder in the current directory",
        "any internal docs, ticket or chat search tools the environment provides",
        "split it into non-overlapping sub-questions, one worker each",
        "give one worker the counter-question",
        "| Quick | 0 to 2 | cheap tier |",
        "| Medium | up to 3 | mid tier |",
        "| Very thorough | up to 4 | mid tier |",
        "Never use the top tier for a worker or the verifier",
        "**Hard cap:** at most 4 workers plus 1 verifier per run. A rerun of a failed worker counts against the cap.",
        "Start the workers in parallel through the host's child-agent capability",
        "Read [references/sources.md](references/sources.md) before using internal or external sources",
        "never create, update, or delete tools",
        "give one fresh mid-tier verifier the draft, every citation, and the verifier brief in [briefs.md](briefs.md)",
        "`supported`, `unsupported`, or `unsure` per claim",
        "do not soften it into a weaker unsupported claim",
        "The verifier gets one round",
        "Start the report with frontmatter so later sessions can find it",
        "Outside a repository, save it under the current working directory at `research/YYYY-MM-DD-topic-slug.md`, never a temp directory",
        "A chat-only request takes precedence over the file default",
        "The report, and a directory needed to hold it, are the only allowed writes outside a scratch experiment's directory",
        "give a short answer, the report's absolute path, and any material limitation",
        "label it untested, and run inline unless the user confirms",
    ],
    "briefs.md": [
        "## Worker brief",
        "Another worker covers each other sub-question, so stay inside yours",
        "If you hold the counter-question, look for evidence that the leading answer is wrong",
        "Return text only; write no files",
        "## Verifier brief",
        "Do not add new findings or research beyond checking",
        "Return `supported`, `unsupported`, or `unsure` per claim",
        "give the strongest argument that the answer is wrong or incomplete",
    ],
    "references/claude-code.md": [
        "accepts only the aliases `sonnet`, `opus`, `haiku`, and `fable`",
        "| Repository-only sub-question | `Explore` | `sonnet` |",
        "| Verifier | `general-purpose` | `sonnet` |",
        "every worker and the verifier use `sonnet`, at every depth",
        "Never pass `haiku`, `opus`, or `fable` for a worker or the verifier",
    ],
    "references/codex.md": [
        "Untested: no research run has exercised this mapping yet",
        "Never choose the top or most expensive model tier for a worker or the verifier",
        "report the actual tier in the report's coverage section",
        "If that model is the top tier, start no children",
    ],
    "references/cursor.md": [
        "Untested: the Task tool's schema was inspected",
        "accepts only the slugs the session lists as available subagent models",
        "Never pick a top-tier slug for a worker or the verifier",
        "If the parent's model is the top tier, never use `inherit`",
    ],
    "references/sources.md": [
        "Use any internal docs, ticket or chat search tools the environment provides",
        "pick tools by what they do, not by name",
        "Use only tools that search, list, get, or read",
        "Never call a tool whose name or description creates, updates, writes, patches, moves, sends, or deletes",
        "Optional example: Context7",
        "Optional example: Exa",
        "Use the host's web search and fetch tools",
        "Generalize confidential terms before any external search",
    ],
}
for rs_relative, rs_phrases in rs_contracts.items():
    rs_path = rs_dir / rs_relative
    if not rs_path.is_file():
        raise SystemExit(f"research {rs_relative} is missing")
    rs_text = " ".join(rs_path.read_text(encoding="utf-8").split())
    for rs_phrase in rs_phrases:
        if rs_phrase not in rs_text:
            raise SystemExit(f"research {rs_relative} missing contract: {rs_phrase}")
rs_core = (rs_dir / "SKILL.md").read_text(encoding="utf-8")
if "Outside a repository, return the report in chat" in rs_core:
    raise SystemExit("research must save the report outside a repository, not return it in chat only")
for rs_generic in ["SKILL.md", "briefs.md"]:
    if re.search(r"claude-(?:haiku|sonnet|opus)|\b(?:Haiku|Sonnet|Opus|GPT|Gemini)\b|mcporter|[Cc]ontext7|\bExa\b|_exa\b|subagent_type|\bExplore\b|generalPurpose|general-purpose", (rs_dir / rs_generic).read_text(encoding="utf-8")):
        raise SystemExit(f"research {rs_generic} must stay host-agnostic")
for rs_generic in ["SKILL.md", "briefs.md", "references/sources.md"]:
    if re.search(r"(?i)obsidian|confluence|slack|jira|mcporter|vault", (rs_dir / rs_generic).read_text(encoding="utf-8")):
        raise SystemExit(f"research {rs_generic} must describe internal sources generically, not name machine-specific tools")
rs_handoffs = {
    skill_root / "create-plan" / "references" / "discovery-and-research.md": "run `research` as the evidence step and cite its report in `Context and evidence`",
    skill_root / "execute-task-end-to-end" / "SKILL.md": "run `$srulik-toolkit:research` first and give its report to the plan",
}
for rs_path, rs_phrase in rs_handoffs.items():
    if rs_phrase not in " ".join(rs_path.read_text(encoding="utf-8").split()):
        raise SystemExit(f"{rs_path.relative_to(root)} must hand off to research: {rs_phrase}")
