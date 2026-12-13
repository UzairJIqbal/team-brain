# Team Brain eval

Does Team Brain reduce repeated mistakes? This harness answers it. It is offline tooling and never runs in the request path (AGENTS.md §11).

- **30 tasks** in [tasks.ts](tasks.ts). Each one is built so a known team mistake can repeat (a convention, a library quirk, a past decision). Each has a seeded memory and an automatic check on the files the agent leaves behind. All tasks are scored by the automatic check, none by an LLM judge.
- **Every task runs twice** with the same agent and settings: without and with the Team Brain MCP connected.
- **Paired result**: repeat-mistake rate for both, McNemar p-value, and the tasks that still repeated. If memory did not help, the report says so.
- **Frozen**: [tasks.lock](tasks.lock) holds a hash of the task set. The runner refuses to run if the tasks changed afterwards. Do not edit tasks to improve the number.

## Run it

```bash
node eval/run.ts selftest   # free: proves each check flags its mistake and passes a correct run
```

Use a dedicated eval team in the dashboard. Create an agent key there, then:

```bash
export TB_MCP_URL=https://teambrain.app/api/mcp
export TB_MCP_KEY=tb_live_...          # the eval team's agent key
export TB_ORG_ID=org_...               # the eval team's Clerk org id
node eval/run.ts seed                  # stores the 30 memories once

# The agent must read the task prompt on stdin, edit files in its working directory,
# and use ONLY the MCP servers it is given ({mcp} is replaced per condition).
export EVAL_AGENT_CMD='claude -p --model claude-sonnet-5-5 --permission-mode acceptEdits --allowedTools "mcp__team-brain__*" --strict-mcp-config {mcp}'
export EVAL_SETTINGS='Claude Code headless, model X, same prompts both conditions'
node eval/run.ts run --limit 3         # try a few first; the run resumes where it stopped
node eval/run.ts run
node eval/run.ts report                # prints the result and writes eval/results/run.import.json
npx convex run evals:importRunForOrg "$(cat eval/results/run.import.json)"
```

In the "with" condition the task directory also gets a `CLAUDE.md` with the install instruction from the Connect page ("call recall before a task, remember after a surprise"), so the run matches a team that followed the install guide. The "without" condition has neither the MCP server nor that file.

The Eval page then shows the run instead of the sample data.

A real run spends the agent's usage (60 headless sessions). Check which plan or key pays for it before you start.
