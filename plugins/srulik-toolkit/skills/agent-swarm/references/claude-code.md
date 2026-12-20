# Graph batches on Claude Code

Use the Workflow tool only with the user's explicit opt-in for this run.
Invoking this skill alone is never consent. Without consent, the tool, or an
exact mapping to the chosen model and effort, use ordinary delegation.

Keep the parent in charge of the live page and every graph command. After
`next` and `pick`, collect only ready Claude agent tasks that the host can
run at the exact pick. Check the active tier's model identity, provider,
effort and isolation against the host before including a task. Do not guess
the model from its family. Never send parent tasks, shell commands, write
instructions or credentials. A reporting agent can draft text, but only the
parent handles the write returned by `done`.

Call Workflow once per nonempty eligible batch with `scriptPath` set to the
absolute path of [agent-batch.js](../../../scripts/claude-code/agent-batch.js)
and structured `args` shaped like this:

```json
{"optedIn":true,"tasks":[{"key":"review/0/1/1","taskType":"agent","kind":"code-review","model":"opus","effort":"high","fields":["findings"],"brief":"Review the supplied diff and return findings."}]}
```

Use node/index/round/attempt as the unique key, the node's `out` list as
`fields`, and prompt, item, input, graph index path and scope as the brief.
Use a worktree for code. Keep other picks on ordinary transport. For over
1,000 tasks or an unsupported schema, use ordinary delegation for the excess.

Retain the batch handle and key map. On completion match by key, reject
duplicate or unknown keys, and pass each valid value to `done` as output
with the original identity and any attachments separated. Treat a null,
missing or invalid value as a failed child under the graph retry policy.
On ambiguous delivery, reconcile the original handle before retrying.
Never launch a second copy of work that may be running.

The script is tested with fake agents. The native tool is **unverified at runtime**.
