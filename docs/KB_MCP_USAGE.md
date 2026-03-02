# Knowledge Base MCP: Worker Container & Cursor Agent

How to use the Knowledge Base MCP server from (1) the **worker container** and (2) the **Cursor agent** (IDE or CLI).

---

## 1. How the KB MCP server works

- The KB MCP server is a **stdio** server: it is **spawned by the client** (Cursor or the agent process). The client starts it (e.g. `npx tsx scripts/mcp-servers/kb-server.ts`) and talks over stdin/stdout.
- Each tool accepts **`workspace_path`** (optional). When provided, the server resolves it to a canonical absolute path and uses that project’s `.opencode/database.db`. When omitted, the server uses **`WORKSPACE_PATH`** env or the process **cwd** as default — so in single-workspace or container setups the agent can omit the argument.
- The **worker container** does not “use” MCP directly: it runs Temporal activities. The **agent** (Cursor CLI or opencode) is what uses MCP. So “using from the worker” means: when the worker spawns the agent, that agent must have the KB MCP server in its config and be able to run it.

---

## 2. Using with Cursor (IDE or agent CLI) on your machine

### 2.1 Cursor IDE (desktop)

1. Open **Cursor Settings** → **MCP** (or **Features** → **MCP**).
2. Add a new MCP server, e.g. **knowledge-base**:
   - **Type**: Command / stdio
   - **Command**: `npx`
   - **Args**: `tsx`, `scripts/mcp-servers/kb-server.ts`  
     (use absolute path if needed: `/path/to/numex/scripts/mcp-servers/kb-server.ts`)
3. Ensure you run Cursor (or the terminal that spawns the server) from the **repo root** so the script and `src/` resolve.

When the agent uses a tool (`kb_list`, `kb_search`, etc.), it can pass **`workspace_path`** (recommended for multiple workspaces). If omitted, the server uses `WORKSPACE_PATH` env or cwd. You can:
- Say in the chat: “Use workspace path `./workspaces/my-project` for KB tools.”
- Or set **env** when starting the server: `export WORKSPACE_PATH=/path/to/workspace` (see 2.3).

### 2.2 opencode.json (opencode / agent config)

If your agent reads MCP from `opencode.json` in the project:

```json
{
  "mcp": {
    "github": { "type": "remote", "url": "https://api.githubcopilot.com/mcp/", "headers": { "Authorization": "Bearer {env:GITHUB_TOKEN}" } },
    "todo": { "type": "local", "command": ["npx", "-y", "task-list-mcp@latest"] },
    "knowledge-base": {
      "type": "local",
      "command": ["npx", "tsx", "scripts/mcp-servers/kb-server.ts"]
    }
  }
}
```

From the repo root, the agent will spawn that command and get `kb_list`, `kb_search`, `kb_semantic_search`, `kb_show`, `kb_delete`, `kb_update`. The agent must pass **`workspace_path`** in each call (e.g. from the current workspace or from your instructions).

### 2.3 Default workspace via env

The KB MCP server supports a default workspace when **`workspace_path`** is omitted in a tool call:

- **`WORKSPACE_PATH`** — if set, used as the default workspace path.
- Otherwise the server uses **process cwd** (the working directory of the MCP server process).

Example:

```bash
export WORKSPACE_PATH=/path/to/numex/workspaces/my-project
```

Then the agent can omit `workspace_path` in kb_* calls when working in a single workspace. For **multiple workspaces**, the CLI and worker prompts now instruct the agent to pass the current workspace path explicitly.

---

## 3. Using from the worker container

The **Temporal worker** runs in Docker and executes activities; it does not connect to MCP. The **agent** (Cursor CLI or opencode) is what uses MCP, and it is the worker that **spawns** that agent (e.g. via `agentProcess.spawnAgentAndCollectResponse`). So “using KB MCP from the worker container” means: **the agent process that runs inside the worker container must have the KB MCP server in its config and be able to execute it.**

### 3.1 What must be true in the container

1. **KB MCP server runnable**
   - The container must be able to run the KB server (e.g. `npx tsx scripts/mcp-servers/kb-server.ts` or `node dist/scripts/mcp-servers/kb-server.js` if you build it).
2. **Agent MCP config**
   - The config that the **agent** reads (e.g. `opencode.json` or Cursor MCP config) must list the knowledge-base server with the **same command** that works inside the container (paths must be valid in the container).
3. **Workspace path in context**
   - When your app builds the prompt for the agent, include the workspace path, e.g. “Use `workspace_path: /workspaces/<project>` for all kb_* tools.” The agent then passes that into each KB tool call.

### 3.2 Making the KB server available in the worker image

**Option A – Keep using TS and tsx in the image**

- In `Dockerfile.worker`:
  - Copy the MCP server script and (if needed) install `tsx` in the production stage.
- Example (conceptually):

```dockerfile
# In Dockerfile.worker production stage, after COPY --from=builder
COPY scripts/ ./scripts/

# If you need tsx to run the TS script (no build):
RUN npm install -g tsx
# Or: RUN npm install tsx --save (if you run via npx tsx)
```

- Then the agent’s MCP config in the container must point to a command that exists in the image, e.g.:
  - `npx tsx /app/scripts/mcp-servers/kb-server.ts`
  - or `node /app/node_modules/.bin/tsx /app/scripts/mcp-servers/kb-server.ts`

**Option B – Build the MCP server and run with Node**

- Add `scripts/mcp-servers/` to the TypeScript build so you get e.g. `dist/scripts/mcp-servers/kb-server.js`.
- In the server script, use a runtime path that works in the container: e.g. dynamic import from `../../dist/...` or from `../../src/...` depending on whether you ship `dist` or `src` in the image.
- In `Dockerfile.worker`, copy the built script (and any needed `dist`/`src` tree).
- MCP config in the container would then use:
  - `node /app/dist/scripts/mcp-servers/kb-server.js`

### 3.3 Agent config inside the container

The agent (Cursor CLI or opencode) that runs inside the worker container must see an MCP config that includes the KB server. How it finds config depends on the agent:

- **opencode**: Often reads `opencode.json` from the **workspace** or a fixed path. So that JSON must be present at the path the agent uses (e.g. inside the mounted workspace or under `/app`), and it must list the knowledge-base server with a command that runs inside the container (see 3.2).
- **Cursor CLI (`agent`)**: May use a global or project MCP config; that config must be available inside the container and point to the same command.

Example `opencode.json` **inside the container** (path must match what the agent expects):

```json
{
  "mcp": {
    "knowledge-base": {
      "type": "local",
      "command": ["npx", "tsx", "/app/scripts/mcp-servers/kb-server.ts"]
    }
  }
}
```

Use `/app/scripts/...` only if that’s where the Dockerfile copies the script (see 3.2).

### 3.4 Passing workspace path to the agent

When your code calls `agentProcess.spawnAgentAndCollectResponse(prompt, workspacePath, ...)`:

- Put in the prompt that the agent should use **this workspace path** for all KB tools, e.g.  
  “For all knowledge-base MCP tools (kb_list, kb_search, …), use workspace_path: `<workspacePath>`.”
- Then the agent can call e.g. `kb_list({ "workspace_path": "/workspaces/my-project" })` correctly.

---

## 4. Summary

| Where you run things | Who uses MCP | What you configure |
|----------------------|-------------|--------------------|
| **Your machine (Cursor IDE)** | Cursor | Settings → MCP: add server with command `npx tsx scripts/mcp-servers/kb-server.ts` (or absolute path). Tell the agent which `workspace_path` to use. |
| **Your machine (opencode CLI)** | opencode | `opencode.json` in project with `mcp.knowledge-base` and the same command. Agent must pass `workspace_path` in tool calls. |
| **Worker container** | Agent spawned by worker | 1) Worker image must include and run the KB server (script + tsx or built JS). 2) Agent’s MCP config (e.g. `opencode.json` in container) must list knowledge-base with that command. 3) Prompt from your app must tell the agent which `workspace_path` to use for kb_* tools. |

The KB MCP server itself is **always** used by the **agent** (Cursor or opencode). The worker container only needs to run that agent with the right config and to make the KB server binary/script available so the agent can spawn it over stdio.
