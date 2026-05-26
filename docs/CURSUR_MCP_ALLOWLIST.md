# Cursur: Allow Agent to Use MCP Tools

If the agent does **not** call the GitHub MCP review tool (e.g. you see "Agent did NOT call pull_request_review_write MCP tool!"), the Cursur CLI may be restricting tool use via its **allowlist**.

## Fix: Add MCP to the allow list

Edit **`.cursur/cli-config.json`** and add MCP-related entries to `permissions.allow`.

### Current (restrictive) example

```json
"permissions": {
  "allow": [
    "Shell(ls)"
  ],
  "deny": []
}
```

### Recommended (allow MCP / GitHub review)

Add these entries to the `allow` array (keep existing entries like `"Shell(ls)"` if you need them):

```json
"permissions": {
  "allow": [
    "Shell(ls)",
    "MCP",
    "mcp_github_pull_request_review_write",
    "mcp_github_add_comment_to_pending_review",
    "mcp_github_pull_request_read",
    "mcp_github_get_file_contents",
    "mcp_github_list_mcp_resources"
  ],
  "deny": []
}
```

- **`MCP`** – Allow MCP tools in general (if your Cursur version supports it).
- **`mcp_github_pull_request_review_write`** – Required for creating and submitting PR reviews.
- **`mcp_github_add_comment_to_pending_review`** – Required for inline review comments.
- **`mcp_github_pull_request_read`** – For reading PR details and diff.
- **`mcp_github_get_file_contents`** – For reading repo files.
- **`mcp_github_list_mcp_resources`** – For MCP resource listing.

If Cursur uses different names (e.g. camelCase or without `mcp_github_` prefix), check the agent’s tool list in logs and add those exact names to `allow`.

## After editing

Restart or reload the agent/Cursur process so the new config is applied (e.g. restart the API/worker or the Cursur CLI).

## Docker: MCP auto-approval (no image rebuild)

If the agent in Docker prompts to approve MCP servers (e.g. after adding or renaming one like "todo"):

1. **You do not need to rebuild `Dockerfile.cursur`.** The app now builds the MCP approval list from the current `mcp.json` so new/renamed servers are included.

2. **Ensure `.cursur` is mounted and contains `mcp.json`.** In `docker-compose` the worker already mounts `.cursur:/root/.cursor/`. The file `mcp.json` must be present in that directory (i.e. `.cursur/mcp.json` in the repo). Its `mcpServers` keys (e.g. `todo`, `github`) are used to pre-approve those MCPs for the agent.

3. **Restart the temporal-worker** after pulling the code change so new snapshots get the updated approval list.
