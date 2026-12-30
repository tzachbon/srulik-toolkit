<div align="center">

<img src="srulik-toolkit.png" alt="Srulik Toolkit" width="500"/>

# Srulik Toolkit

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Claude Code](https://img.shields.io/badge/Claude_Code-supported-6C47FF)](https://claude.ai/code)
[![Codex](https://img.shields.io/badge/OpenAI_Codex-supported-111111)](https://github.com/openai/codex)
[![Cursor](https://img.shields.io/badge/Cursor-supported-000000)](https://cursor.com)
[![Validate](https://github.com/tzachbon/srulik-toolkit/actions/workflows/validate.yml/badge.svg)](https://github.com/tzachbon/srulik-toolkit/actions/workflows/validate.yml)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

**Thirty focused skills for understanding, planning, and shipping software with Claude Code, Codex, and Cursor.**

[Install](#install) · [Skills](#skills) · [mcporter](#mcporter-plugin) · [Contributing](#contributing) · [Reference](docs/reference.md)

</div>

Each skill works on its own. Install the plugin, then name a skill or describe
the task in plain language. `handoff` runs only when named.

## Install

Restart your agent after installing. Updates, uninstall, and hook details are in
the [reference](docs/reference.md).

### Claude Code

```text
/plugin marketplace add tzachbon/srulik-toolkit
/plugin install srulik-toolkit@srulik-toolkit
```

### Codex

```bash
codex plugin marketplace add tzachbon/srulik-toolkit --ref main
codex plugin add srulik-toolkit@srulik-toolkit
```

Then open `/hooks` and trust the plugin hook.

### Cursor

```bash
git clone https://github.com/tzachbon/srulik-toolkit.git
cp -R srulik-toolkit/plugins/srulik-toolkit ~/.cursor/plugins/local/srulik-toolkit
```

Copy the folder instead of symlinking it; Cursor skips outside symlinks. The
startup hook runs from `hooks/hooks-cursor.json`.

### Oh My Pi

Add the installed plugin directory to a profile's `extensions` list. Skills load
through `skill://<name>`; lifecycle hooks do not run.

## Skills

Codex uses `$skill-name`; Claude Code also exposes skills as slash commands.

```text
$create-plan Add offline support to this app
$review-pro-max Review the changes on my current branch
$execute-task-end-to-end Fix the crash when the config file is empty
```

| Skill | Use it to |
| --- | --- |
| [`can-you-help`](plugins/srulik-toolkit/skills/can-you-help/SKILL.md) | Figure out what a supplied request needs. |
| [`to-project`](plugins/srulik-toolkit/skills/to-project/SKILL.md) | Turn an idea or folder into a project. |
| [`define-goal`](plugins/srulik-toolkit/skills/define-goal/SKILL.md) | Set a verifiable goal from the conversation or a supplied task. Say “draft only” to preview it. |
| [`project-goals`](plugins/srulik-toolkit/skills/project-goals/SKILL.md) | Decide how a project and its parts are measured, and re-measure them. |
| [`design-principles`](plugins/srulik-toolkit/skills/design-principles/SKILL.md) | Record the tradeoff rules that let agents decide as you would. |
| [`create-plan`](plugins/srulik-toolkit/skills/create-plan/SKILL.md) | Research and write an execution-ready plan. |
| [`implement-plan`](plugins/srulik-toolkit/skills/implement-plan/SKILL.md) | Execute an approved plan with review loops. |
| [`skill-creator`](plugins/srulik-toolkit/skills/skill-creator/SKILL.md) | Create, edit, and evaluate a skill. |
| [`create-pr`](plugins/srulik-toolkit/skills/create-pr/SKILL.md) | Open a PR with review evidence. |
| [`execute-task-end-to-end`](plugins/srulik-toolkit/skills/execute-task-end-to-end/SKILL.md) | Go from a clear request to a merged PR; stops at merge-ready when you say so. |
| [`ui-ux-review`](plugins/srulik-toolkit/skills/ui-ux-review/SKILL.md) | Review UI against real renders and the design system. |
| [`make-it-verifiable`](plugins/srulik-toolkit/skills/make-it-verifiable/SKILL.md) | Pair every claim with a check proven to fail first. |
| [`review-pro-max`](plugins/srulik-toolkit/skills/review-pro-max/SKILL.md) | Review a diff, branch, or PR. |
| [`stay-in-scope`](plugins/srulik-toolkit/skills/stay-in-scope/SKILL.md) | Pin what was asked, tell the goal from an example, pull drifting work back, check that a blocker is real, and get a generic mechanism's design approved before it is built. |
| [`agent-swarm`](plugins/srulik-toolkit/skills/agent-swarm/SKILL.md) | Run a live graph with native T3 workflows, opt-in Claude Code batches, or the portable driver. |
| [`tdd`](plugins/srulik-toolkit/skills/tdd/SKILL.md) | Build test-first, red-green-refactor. |
| [`keep-it-simple`](plugins/srulik-toolkit/skills/keep-it-simple/SKILL.md) | Find the smallest correct plan or change, without shrinking the goal. |
| [`research`](plugins/srulik-toolkit/skills/research/SKILL.md) | Answer a question, or judge an idea, with cited, checked evidence and save a dated report. |
| [`tour`](plugins/srulik-toolkit/skills/tour/SKILL.md) | Explain how something evolved, with visuals. |
| [`show-me`](plugins/srulik-toolkit/skills/show-me/SKILL.md) | Explain a topic with diagrams. |
| [`stop-slop`](plugins/srulik-toolkit/skills/stop-slop/SKILL.md) | Tighten prose without losing facts. |
| [`no-prose`](plugins/srulik-toolkit/skills/no-prose/SKILL.md) | Replace agent-facing prose with checks; prune the rest by ablation. Copied from Cursor's pstack (Lauren Tan). |
| [`principle-encode-lessons-in-structure`](plugins/srulik-toolkit/skills/principle-encode-lessons-in-structure/SKILL.md) | Turn repeated instructions into checks. Explicit invocation; bundled for `no-prose`. |
| [`pr-babysit`](plugins/srulik-toolkit/skills/pr-babysit/SKILL.md) | Watch a PR through CI and review. |
| [`resolving-merge-conflicts`](plugins/srulik-toolkit/skills/resolving-merge-conflicts/SKILL.md) | Resolve conflicts keeping both sides' intent. |
| [`fix-ci`](plugins/srulik-toolkit/skills/fix-ci/SKILL.md) | Diagnose and fix failing checks. |
| [`recap`](plugins/srulik-toolkit/skills/recap/SKILL.md) | Catch up on a session. |
| [`handoff`](plugins/srulik-toolkit/skills/handoff/SKILL.md) | Write notes for the next agent. |
| [`refresh`](plugins/srulik-toolkit/skills/refresh/SKILL.md) | Pick up stale or handed-off work: drop it or update and continue. Replaces `takeover`. Adapted from Theo Browne. |
| [`retro`](plugins/srulik-toolkit/skills/retro/SKILL.md) | Learn from a session. Adapted from Matt Pocock. |

Recommended models: the Claude family (except Haiku) and Gemini 4 Neon, on whichever host runs
them (Neon is available in Cursor and Antigravity, for example). When you leave
the model open, `agent-swarm` puts a runnable one ahead of the benchmark ranking
(except graph mode's `cheap` tier, which ranks by price) and `review-pro-max`
seats Neon for its Google seat when it is runnable. A model you name still wins.

More examples are in the [reference](docs/reference.md#example-prompts); how skills
hand off to each other is in [docs/workflow.md](docs/workflow.md).

## Self-learning

The plugin logs your corrections and failed checks, reviews them in the
background at the next session start (at most once a day per project), and adds
lessons seen twice to later sessions. Skill fixes go to a local override, and
project fixes to a local `srulik-learn/<slug>` branch. State stays in
`~/.srulik-toolkit/learn`. Set `SRULIK_TOOLKIT_LEARN=0` to turn it off, or
`SRULIK_TOOLKIT_LEARN_PRS=1` to open draft pull requests for project fixes.
`node <plugin>/scripts/learn.js stats` shows whether each lesson's signal stopped
recurring. Details are in the [reference](docs/reference.md#self-learning).

## mcporter plugin

[`mcporter-plugin`](plugins/mcporter-plugin/README.md), installed separately, moves
your MCP servers into [mcporter](https://github.com/openclaw/mcporter); agents then
call them through its CLI and saved scripts, with 74-76% fewer input tokens on a
20-call task.

![How it works](plugins/mcporter-plugin/assets/how-it-works.svg)
![Benchmark](plugins/mcporter-plugin/assets/benchmark.svg)

## Contributing

Contributions of any size are welcome.

- Bugs, questions, and skill ideas: [open an issue](https://github.com/tzachbon/srulik-toolkit/issues/new/choose).
- Pull requests: read [CONTRIBUTING.md](CONTRIBUTING.md), then run `./scripts/validate.sh`.
- Vulnerabilities: report privately via [SECURITY.md](SECURITY.md).
- Maintainers: see [srulik-toolkit-release](.agents/skills/srulik-toolkit-release/SKILL.md).

This project follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE). Source notices are in [NOTICE.md](NOTICE.md).
