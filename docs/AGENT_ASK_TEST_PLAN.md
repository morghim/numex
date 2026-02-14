# Agent Ask (Issue #86) — Test Plan

Test plan for the CLI command `agent ask` (ask agent on workspace with codebase + optional KB context).

---

## Unit tests

**File:** `src/cli/commands/__tests__/agent.commands.test.ts`

| Case | Description | Expected |
|------|-------------|----------|
| **Registration** | Agent command and ask subcommand exist | `agent` command has subcommand `ask` with alias `?`; description mentions "Ask the agent" and "codebase". |
| **Empty question** | Invoke `agent ask` with no question (no arg, no `--question`) | Process exits with code 1; error message about providing a question. |
| **Mocks** | All external deps mocked | `cursorAgentService.spawnAgentAndCollectResponse`, `projectService.getProjectByWorkspace`, `analyzeCodebase`, `buildPromptContext`, `selectProject` are mocked. |
| **With `--workspace`** | `agent ask "What is the entry point?" --workspace /my/ws` | `analyzeCodebase('/my/ws')` and `spawnAgentAndCollectResponse(prompt, '/my/ws', { mode: 'ask', timeout: 300000, model })` called; prompt contains the question. |
| **With `--question`** | `agent ask --workspace /w --question "Where are tests?"` | Same as above; prompt contains "Where are tests?". |
| **With `--no-kb`** | `agent ask "Explain auth" --workspace /proj --no-kb` | `buildPromptContext` is **not** called; prompt does not contain "LEARNED CONTEXT". |
| **KB context (no `--no-kb`)** | Project exists for workspace, question provided | `buildPromptContext` called with `workspacePath`, `projectId` (e.g. `githubRepo`), `taskTitle`, `taskDescription`; prompt contains learned context block. |
| **AgentResponse object** | `spawnAgentAndCollectResponse` returns `{ text, mcpToolCalls }` | Command completes without throw; response text is used for output. |

**Run unit tests:**
```bash
npm test -- --run src/cli/commands/__tests__/agent.commands.test.ts
# or
npx vitest run src/cli/commands/__tests__/agent.commands.test.ts
```

---

## Manual / integration cases

Run from repo root. Requires Cursor agent binary and (for KB cases) a workspace that has a linked project.

| Case | Command | Expected |
|------|---------|----------|
| **With `--workspace`** | `npm run cli -- agent ask "Where is the API entry point?" --workspace /path/to/your/workspace` | Codebase analysis runs; agent responds with answer; no backlog/issue created. |
| **Without `--workspace`** | `npm run cli -- agent ask "What does this service do?"` (from a dir with a selected project, or cwd used) | If project selected: same as above. If none: workspace = cwd; codebase analysis for cwd; no KB if no project. |
| **With `--no-kb`** | `npm run cli -- agent ask "Explain the auth flow" --workspace /path/to/project --no-kb` | No KB/learned context in prompt; codebase context only; agent responds. |
| **Invalid / empty question** | `npm run cli -- agent ask` or `npm run cli -- agent ask ""` | Error message (e.g. "Please provide a question"); exit code 1. |
| **Alias `?`** | `npm run cli -- agent ? "How do I run tests?" --workspace /path/to/workspace` | Same behavior as `agent ask`. |

---

## Summary

- **Unit:** Registration, empty question, mocks, `--workspace`, `--question`, `--no-kb`, KB inclusion when project exists, `AgentResponse` handling.
- **Manual:** With/without `--workspace`, with `--no-kb`, invalid/empty question, alias `?`.
