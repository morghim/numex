# Rollback: Agent Ask (Issue #86)

To remove the `agent ask` CLI feature, apply the following. **No database migrations** are required.

---

## 1. Remove the subcommand and handler

**File:** `src/cli/commands/agent.commands.ts`

- Remove the entire **`agent ask`** block: the `.command('ask')` ... `.action(...)` chain (from `// Ask agent on workspace` through the closing `});` before `// Create agent`).
- Revert the **imports** added for agent ask:
  - Remove: `projectService`, `cursorAgentService`, `analyzeCodebase`, `buildPromptContext`, `config` (if they are not used elsewhere in the file).
  - Keep any imports that other agent commands still use (e.g. `agentService`, `todoService`, `format*`, `selectProject`, `selectAgent`, etc.).

---

## 2. Remove or trim tests

**File:** `src/cli/commands/__tests__/agent.commands.test.ts`

- **Option A:** Remove the whole file if it only existed for agent ask and no other agent CLI tests.
- **Option B:** Keep the file but remove the **"Agent ask (Issue #86)"** `describe` block and all tests inside it (empty question, analyzeCodebase/spawnAgentAndCollectResponse, --question, --no-kb, KB context, AgentResponse). Remove the ask-related mocks (`askMocks`, and the vi.mock for cursor-agent, project, codebase-analysis, prompt-context-builder) if no other tests in that file use them. Keep the "Command structure" describe if it only tests agent/ask registration; either trim to other commands or remove if everything was ask-related.

---

## 3. Revert docs

- **`docs/USER_GUIDE.md`**  
  Remove the subsection **"Ask agent on workspace (codebase + KB context)"** (the block with the description, bash examples, and bullet points about Workspace and KB context).

- **`docs/FILES_TO_INSPECT.md`**  
  Remove the section **"Issue #86 — Agent Ask (CLI: codebase + KB context)"** (the table of 11 files and the "Related Documentation" bullet for Agent ask).

- **`docs/AGENT_ASK_TEST_PLAN.md`**  
  Delete the file (or move to `docs/archive/` if you keep archive copies).

- **`docs/ROLLBACK_AGENT_ASK.md`**  
  Optional: delete this file after rollback is complete, or keep for reference.

---

## 4. Migrations

**None.** The agent ask feature does not add or change database schema or migrations.

---

## Verification after rollback

- `npm run cli -- agent --help` — should **not** list `ask` or `?`.
- `npm test -- --run src/cli/commands/__tests__/agent.commands.test.ts` — should still pass if you kept the file and left other tests; if you removed the file, omit this or run a different test path.
