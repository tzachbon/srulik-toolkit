# Ambition stance: moonshot targets are pursued at their stated size and shrunk
# only openly; minimal applies to means, never to goals.
ambition_contract = {
    "keep-it-simple/SKILL.md": [
        "## Ambitious goals",
        "every bug the request names, drawn from all the evidence for it",
        "Minimal applies to the means, never to the goal.",
        "half of the non-test source lines gone with every existing check still present and green",
        "Never shrink a goal silently.",
        "name the original target, the proposed one, and the evidence that changed it",
        "recommend the full target unless evidence already shows it unreachable",
        "it never adds goals, and it never relaxes security, authorization scope, honest measurement, or an agreed check",
    ],
    "create-plan/SKILL.md": ["Record the user's stated target verbatim", "record the smaller target as the acceptance criterion and keep the original beside it"],
    "create-plan/references/grilling.md": [
        "shrinking the user's stated target without saying so",
        "recommend the full stated target unless evidence already shows it unreachable",
    ],
    "create-plan/references/autonomous.md": ["accepting a target smaller than the user's stated target"],
    "make-it-verifiable/SKILL.md": [
        "A quantified claim is checked at its stated quantity",
        "on the same agreed workload and environment over repeated runs",
        "keeps its normal contract-mode status, such as `pending-green`",
        "falls short of the quantity is never `verified`",
    ],
    "tdd/SKILL.md": [
        "## Moonshot test requests",
        "enumerate the whole set",
        "agree the seam for each category of member",
        "instead of weakening the property",
        "fix it only when the request asks",
        "get the user's approval before substituting another kind",
    ],
    "review-pro-max/SKILL.md": [
        "delivers less than its stated target without saying so",
        "it blocks only as a committed-spec or acceptance-criteria violation",
    ],
    "execute-task-end-to-end/SKILL.md": [
        "the smallest complete change that reaches the full agreed target",
        "the PR is not `MERGE READY` until the user accepts that target",
    ],
}
for path, tokens in ambition_contract.items():
    text = (skill_root / path).read_text(encoding="utf-8")
    missing = [token for token in tokens if token not in text]
    if missing:
        raise SystemExit(f"{path} is missing its ambition contract: {missing}")
