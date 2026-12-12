# Model resolution

Part of the [graph spec](graph-spec.md).

`pick` applies these rules in order and logs the reason for each choice:

1. **Hard filters.** These remove candidates and apply to pinned models too:
   - the owner's `avoid` list for this kind;
   - creators excluded by `differ_from`. A model's creator comes from any AA row for that model, whatever its effort, or else from a first-party provider (`claudeAgent`, `codex`, `antigravity`). A model reached only through a proxy route, such as `oh-my-pi`, has an unknown creator: it is filtered whenever `differ_from` excludes any creator, and if a producer's own creator was unknown, its model is excluded instead;
   - models excluded by `--exclude`;
   - any usage account at or above 80% in some window: it filters candidates whose creator (matched through the provider aliases in `models.js`) or provider instance it names.

   If nothing is left, the result is `BLOCKED`. With `--fallback same-creator`, a `differ_from` exclusion that would leave no candidate is dropped instead, and only that one; the other filters still apply. The pick reason then carries `independence: same-creator` (otherwise `different-creator` whenever `differ_from` excluded anyone).
2. **Signal by kind.** The first source with a score for the model decides:

   | kind | signal |
   | --- | --- |
   | ui-ux | arena.webdev rating |
   | code-review | AA terminal_bench_4_1, then terminal_bench_4_0 |
   | debugging | AA terminal_bench_4_1, then terminal_bench_4_0, then arena.agent score |
   | architecture | AA intelligence_index |
   | agentic | arena.agent score, then AA automation_bench |
   | code | AA terminal_bench_4_1, then terminal_bench_4_0, then arena.agent score |
   | reasoning | AA hle_diamond, then humanitys_last_exam |
   | long-context | AA long_context_reasoning |
   | writing | AA gdpval_elo, then briefcase_elo |

   Every kind then falls back to AA intelligence_index, arena.agent score, arena.webdev rating, then the AA reasoning benchmarks hle_diamond, humanitys_last_exam, critpt_agentic_hard, critpt and long_context_reasoning, skipping any already listed, so a model with a general or reasoning score in either source gets a score. Most AA rows lack intelligence_index, so the reasoning benchmarks are the last resort. A row with none of these eight, such as one with only a coding or agentic benchmark, stays unscored for kinds that don't use it, since a coding score says nothing about UI or writing work. Any other kind uses only these eight.

   A score is matched to the candidate's effort: an entry measured at that effort (such as `claude-opus-5-5-low`, or `Claude Opus 5.5 (Low)` on LMArena, for effort `low`) wins, then the unsuffixed entry. An entry measured at a different effort is never used. LMArena's other parenthesized notes, such as dates or `Codex Harness`, are ignored.

3. **Tier floor.** A candidate's percentile is computed against the whole population that has a score for that signal, not just the runnable candidates. The floors:
   - `standard`: 0.5 or higher;
   - `strong`: 0.75 or higher;
   - `strongest`: the top score;
   - `cheap`: no floor.

   A candidate also passes if it has 10 or more decayed outcomes, or if it has no score but the owner `prefer`s it for this kind.
4. **Posterior.** The benchmark prior is α = 1 + 4p and β = 1 + 4(1 − p), or 3 and 3 when there's no score. Outcomes are added with a 30-day half-life.
5. **Ranking.**
   - The `cheap` tier ranks by blended price, `(3·input + output) / 4`.
   - Other tiers rank only the models the owner `prefer`s for this kind when any of them passed steps 1 and 3, so a note outranks a higher score; the score decides among them. Otherwise they rank only the recommended models when any of them passed: the Claude family except Haiku, and Gemini 4 Neon (`gemini-4-neon`, any effort), on any provider route. A model is Claude when its creator is Anthropic, or, when its creator is unknown, when its ID contains a `claude-` segment. A preferred or recommended model with 10 or more decayed outcomes and a posterior below 0.5 for this kind leaves its group. Exploration samples inside that group too. When neither group has anyone left, every eligible candidate is ranked and the reason carries `recommended_fallback`: `outcomes below 0.5: <models>`, `none met tier <tier>` or `none runnable after filters`. Every pick's reason carries `recommended: true|false`.
   - They rank by posterior mean, or by a Beta sample when exploring.
   - Ties go to the lower price.

