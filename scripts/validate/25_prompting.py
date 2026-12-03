# prompting: skill prose gives reasons for prohibitions and avoids all-caps imperatives.
# Upstream copies that part 7 hash-pins stay verbatim, so they are exempt.
PROMPT_CAPS = re.compile(r"\b(MUST|NEVER|ALWAYS|CRITICAL|IMPORTANT|REQUIRED|DO NOT)\b")
PROMPT_NEG = re.compile(r"\b(never|do not|don't|must not|avoid)\b", re.I)
PROMPT_WHY = re.compile(r"\b(because|so that|otherwise|since|to avoid|to prevent)\b", re.I)
PROMPT_STRIP = re.compile(r"\A---\n.*?\n---\n|```.*?```|`[^`\n]*`|<example>.*?</example>", re.S)


def prompting_violations(path):
    text = PROMPT_STRIP.sub(" ", path.read_text(encoding="utf-8"))
    errors = [f"{path.relative_to(skill_root)}: all-caps imperative {word!r}" for word in sorted(set(PROMPT_CAPS.findall(text)))]
    sentences = re.split(r"(?<=[.!?])\s+", text)
    hits = [index for index, sentence in enumerate(sentences) if PROMPT_NEG.search(sentence)]
    reasoned = sum(1 for index in hits if PROMPT_WHY.search(" ".join(sentences[index:index + 2])))
    if hits and reasoned * 2 < len(hits):
        errors.append(f"{path.relative_to(skill_root)}: {reasoned}/{len(hits)} prohibitions give a reason, need at least half")
    return errors


prompting_upstream = {ui_review_dir / "references" / name for name in ui_sources} | {unslop_dir / name for name in unslop_sources}
prompting_files = sorted(path for path in [*skill_root.glob("*/**/SKILL.md"), *skill_root.glob("*/references/**/*.md")]
                         if path not in prompting_upstream)
if not prompting_files:
    raise SystemExit("prompting check found no skill files")
prompting_problems = [error for path in prompting_files for error in prompting_violations(path)]
if prompting_problems:
    raise SystemExit("prompting check failed:\n" + "\n".join(prompting_problems))
