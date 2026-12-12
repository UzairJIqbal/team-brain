"use client"

import { CodeBlock, CodeToken } from "@/components/tb/code-block"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

const MCP_URL = "https://teambrain.app/api/mcp"

const clients = [
  {
    value: "claude_code",
    label: "Claude Code",
    code: `claude mcp add --transport http team-brain \\\n  ${MCP_URL} \\\n  --header "Authorization: Bearer $TEAM_BRAIN_KEY"`,
    render: (
      <>
        <CodeToken kind="keyword">claude</CodeToken> mcp add --transport http team-brain \{"\n"}
        {"  "}
        <CodeToken kind="string">{MCP_URL}</CodeToken> \{"\n"}
        {"  "}--header <CodeToken kind="string">&quot;Authorization: Bearer $TEAM_BRAIN_KEY&quot;</CodeToken>
      </>
    ),
  },
  {
    value: "codex",
    label: "Codex",
    code: `[mcp_servers.team-brain]\nurl = "${MCP_URL}"\nbearer_token_env_var = "TEAM_BRAIN_KEY"`,
    render: (
      <>
        <CodeToken kind="keyword">[mcp_servers.team-brain]</CodeToken>
        {"\n"}url = <CodeToken kind="string">&quot;{MCP_URL}&quot;</CodeToken>
        {"\n"}bearer_token_env_var = <CodeToken kind="string">&quot;TEAM_BRAIN_KEY&quot;</CodeToken>
      </>
    ),
  },
  { value: "grok_build", label: "Grok Build", note: "(was Cursor)" },
  { value: "vscode", label: "VS Code" },
  { value: "other", label: "Other" },
]

const AGENTS_SNIPPET = `## Team memory
Before you start a task, call recall with the task in one line.
After a failed attempt, a decision, or a surprise,
call remember with the right type.`

/** Underline tabs with code blocks, as on screen 07 (connect an agent). */
function ConnectTabs() {
  return (
    <div className="flex max-w-[720px] flex-col gap-4">
      <Tabs defaultValue="claude_code">
        <div className="overflow-x-auto">
          <TabsList variant="line" className="mb-3 min-w-max">
            {clients.map((client) => (
              <TabsTrigger key={client.value} value={client.value}>
                {client.label}
                {client.note && <span className="type-xs text-ink-3">{client.note}</span>}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {clients.map((client) => (
          <TabsContent key={client.value} value={client.value} className="flex flex-col gap-2.5">
            <p className="type-small text-ink-2">
              Run this once in your project folder. It adds Team Brain for this repo only.
            </p>
            <CodeBlock code={client.code ?? `# ${client.label} setup is shown on the connect screen`}>
              {client.render}
            </CodeBlock>
          </TabsContent>
        ))}
      </Tabs>
      <p className="type-small text-ink-2">
        Then paste this into your repo&apos;s <span className="font-mono">AGENTS.md</span>, so
        agents know when to use it:
      </p>
      <CodeBlock code={AGENTS_SNIPPET} tone="alt">
        <CodeToken kind="comment">## Team memory</CodeToken>
        {"\n"}Before you start a task, call <CodeToken kind="keyword">recall</CodeToken> with the
        task in one line.{"\n"}After a failed attempt, a decision, or a surprise,{"\n"}call{" "}
        <CodeToken kind="keyword">remember</CodeToken> with the right type.
      </CodeBlock>
    </div>
  )
}

export { ConnectTabs }
