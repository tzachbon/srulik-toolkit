# Goal controls

| Surface | Verified interface |
| --- | --- |
| Codex, including inside T3 Code | When exposed, use `get_goal` then `create_goal` with `objective` for a free slot. Prefer guarded creation. `set_goal` can replace or resume a goal. Use it only with explicit authority and known state. |
| [Codex CLI](https://developers.openai.com/codex/cli/slash-commands/) and [Claude Code](https://code.claude.com/docs/en/goal) | Suggest these user commands only if listed locally. Inspect with `/goal`, then enter `/goal ` followed by the paragraph if the slot is free. |

These are tool contracts and documentation, not live write tests. For an
unlisted host, show the discovered mapping as untested and obtain confirmation
before writing.
