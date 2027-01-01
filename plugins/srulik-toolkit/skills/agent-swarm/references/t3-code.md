# Graph mode on T3 Code

This maps the generic steps of graph mode onto T3 Code tools.

| Step | T3 Code |
| --- | --- |
| List runnable models | `orchestrator_capabilities`. Write `[{provider, model, effort}]` to `<run-dir>/candidates.json` and pass it as `pick --candidates <run-dir>/candidates.json` for the providers that can run children. Use each provider instance ID as `provider`, and the effort you intend to use. |
| Read quota | Run `node <plugin root>/scripts/models.js usage > <run-dir>/usage.json` and pass `--usage <run-dir>/usage.json` to `pick`. It calls the host's `aa-models usage` when installed and otherwise records quota as unknown. Where usage needs root, as on hosts whose secrets helper is root-only, use `sudo -n node <plugin root>/scripts/models.js usage`. |
| Delegate a task | `delegate_task` with `target.providerInstanceId`, `target.model`, and the effort in `target.options` (the option ID that `orchestrator_capabilities` lists for that model), all taken from `pick`. Use `mode: "wait"` for one task, or `async` for a batch. Ask the child for JSON matching the node's `out`. Give each writing child, such as an `implement` item, its own checkout with `isolation: "worktree"`, so none switches the shared checkout's branch. |
| A child can't start | Record `done` with `failed` and `final: true`. |
| Open the live page | Run `graph.js view <run-dir> --port 47812 --detach` so the view outlives the turn. Leave it running after the run ends. Share the printed page URL only on exit 0. On failure report stderr and check `<run-dir>/view.log`. It listens on the machine's Tailscale address, so the printed link opens from the owner's other devices; on a machine without Tailscale it stays on loopback. Pass `--host <address>` only to pick another private address the owner reaches. Never use `0.0.0.0` or a public address. T3 lists the server under Servers, and clicking it opens the page. Also open it with `preview_open`: pass the printed page URL as `url` when it is not loopback, because the server then listens only on that address; on loopback, use `target: {kind: "environment-port", port}`. Every run uses port 47812, so a machine has at most one view server, showing the latest run. The launcher replaces a verified earlier view. If the page goes down, check whether a newer run owns the port. Leave a newer view running. Otherwise, rerun the same `view --detach` command for the original run and port. For a legacy listener, have its owner identify and stop it manually before retrying. Reuse the same tab. If `preview_open` fails, report its exact error and the page URL instead. For example, a T3 server running as root makes Chrome refuse to start its sandbox. In that case, never change or restart the T3 server to open the page. |
| Daily refresh | `schedule_task`, daily: `node <plugin root>/scripts/graph.js refresh`. |
| Weekly thread scoring | `schedule_task`, weekly, read-only. Run `graph.js watermark` and list threads updated after its `since` (not since the last job run, so threads held back behind an undecided one are listed again) with `t3_thread_list` (`allProjects: true`) and read each with `t3_thread_read`. Have the cheapest suitable model label each thread as `{updated, model, kind, signals}`, then run `graph.js score <threads.json>` with the file of labels. Keep no thread text. |

Observed on T3 Code on 2026-11-10: `pr-review.yaml` ran on a real pull request with children on Claude (`claudeAgent`), Kimi (`oh-my-pi`) and Gemini (`antigravity`), picked by `pick` and delegated with `delegate_task`. Quota came from `sudo -n aa-models usage`. The live view was served by `graph.js view`; T3's own preview could not open it because the server runs as root, so a headless Chromium captured it instead.

## Native graph workflows

For a new top-level graph on this server, use the bundled interpreter automatically
after `check` and live view startup, before the first `next`. The interpreter
and CLI integration are **unverified at runtime**. Tests use a fake T3 journal.

1. Confirm that the current T3 thread can submit structured results, the server
   runs locally as the same user with equivalent authority, and the registered
   project matches the intended working tree. Check the graph's commands and
   writes against the owner's authority first. A workflow runs inside the server
   process. Never install from an untrusted checkout or accept launch settings
   from a graph, issue or child. Do not delegate when the server would bypass
   sandbox restrictions, when a writing node cannot use a worktree, when
   another parent output is outstanding, or for nested graphs. In those cases
   explain why and use the portable loop. Never turn on Labs or broaden access.
2. Gather candidates and usage as above. For each candidate include `option`,
   the actual effort option ID from the catalog, for example
   `{"provider":"codex","model":"<model id>","effort":"high","option":"reasoningEffort"}`.
   Include only runnable picks that fit the parent's limits and support the
   requested effort, including pinned picks. Keep the usage file current.
3. Write a private launch JSON file outside source control. Set `spec`,
   `runDir`, `cwd`, `candidates` and optional `usage` to absolute paths.
   Set `project` to the registered project ID or root, `runtimeMode` to the
   current thread's actual mode and `inputs` to the graph's input object.
   Do not include secrets. Run `node <plugin-root>/scripts/t3/launch.js <launch.json>`.
   It checks `T3CODE_THREAD_ID` and `t3 workflow list --json --limit 1`,
   installs [srulik-graph.ts](../../../scripts/t3/srulik-graph.ts) under
   `T3CODE_WORKFLOWS` or the T3 home's workflows folder (normally
   `~/.t3/workflows`), then calls `t3 workflow start srulik-graph` with
   one private ticket as input and key. Preserve older definitions and their
   plugin directories. V1 has no predecessors. Never overwrite an unknown,
   newer or locally edited file. Keep launch records private alongside the workflow.
4. For `mode: native`, share the run ID, then **end the launching turn**.
   Follow the Workflows page or `t3 workflow show <runId> --json`. The
   interpreter owns graph commands, including `done` and `apply`. For
   `mode: fallback`, report the reason and run the portable loop. If the
   launcher itself is interrupted, repeat with the same file and directory.
   Never clear the ticket or race a second driver. A late start that lost
   ownership exits without dispatching.

### Parent turns and recovery

The interpreter uses `agent.try` on the original thread, one parent at a
time. Check previous effects before acting, including on correction turns.
Use the existing question and watch tools. While waiting, end the turn without
submitting. On wake complete the original request. Submit
`t3_submit_output` with `json` set to the serialized `{"output":{...}}` or
`{"failed":"reason","final":true}` for refusal. Attachments are siblings
of output. Keep submissions under 200,000 characters. Use file references
for large evidence. The idle grace is 24 hours and the total timeout is seven
days. Neither replaces the watch.

A native run keeps the graph and scripts of the version that started it, so a
plugin update does not change it. One started before 1.51.0 has no `design`
step: before it implements a generic mechanism, get the owner's approval of the
design yourself, or cancel the run and start a new one.

A paused run still owns the graph. Inspect the failed step and target before
resuming. For an unknown write use the ordinary `apply --mark` recovery after
confirming the outcome. For a paused `reconcile/<node>/<index>/<round>/<attempt>`
step, verify the parent or child has stopped and check its effects with the
owner. While paused, record the verified output or a final failure once with
`graph.js done <run-dir>/.srulik-spec.yaml <run-dir> <result.json>` using
that exact node, index, round and attempt. Resume the original workflow.
It checks the terminal report without repeating the turn. If the outcome
is uncertain, leave it paused. Never retry by switching drivers. Cancel via
`t3 workflow cancel <runId>` and verify the run and children stopped before
any replacement. Report the final graph status, blocked work, failed writes
and degraded picks from the run log even if the workflow itself completed.
