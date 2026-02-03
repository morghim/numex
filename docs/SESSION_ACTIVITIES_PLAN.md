# Session Activities Plan

Plan for session activities (get-or-create, connect to issue), using session before chat in workflows, chat management, CLI for new session, and issue-opened flow.

---

## 1. Files to Inspect

| File | Purpose |
|------|--------|
| `src/temporal/activities/session.activities.ts` | **Get-or-create** and **connect-session** Temporal activities; uses `SessionManager`. |
| `src/temporal/activities/__tests__/session.activities.test.ts` | Unit tests for session activities. |
| `src/services/session-manager.ts` | Session persistence: JSON file (`sessions.json`), keyed by repo+issue. |
| `src/services/__tests__/session-manager.test.ts` | Unit tests for `SessionManager`. |
| `src/database/repositories/session.repository.ts` | **DB sessions** (task/agent context: projectId, taskId, agentId) — different from repo#issue sessions. |
| `src/database/repositories/__tests__/session.repository.test.ts` | Tests for DB session repository. |
| `src/types/index.ts` | `SessionMapping`, `SessionInfo` types. |
| `src/utils/paths.ts` | `getIssueKey(repo, issueNum)` for session key. |
| `src/temporal/workflows/planning.workflow.ts` | Uses `getOrCreateSessionIdActivity` before agent, `connectSessionToIssueActivity` after; passes `resumeSessionId` to `getAgentResponseActivity`. |
| `src/temporal/workflows/agent-coordination.workflow.ts` | Uses `task.sessionId` for `resumeSessionId`; no session activities (optional: add when repo+issue exist). |
| `src/temporal/workflows/issue-opened.workflow.ts` | Minimal workflow (workspace prep); agent spawn + session save done in webhook. |
| `src/temporal/workers/main.worker.ts` | Registers `getOrCreateSessionIdActivity`, `connectSessionToIssueActivity`. |
| `src/temporal/activities/agent.activities.ts` | `getAgentResponseActivity` accepts `resumeSessionId`; returns `string` (optional: return `sessionId` from stream). |
| `src/cli/commands/session.commands.ts` | CLI: `session new`, `session get` (get-or-create and connect to issue). |
| `src/cli/commands/__tests__/session.commands.test.ts` | CLI session command tests. |
| `src/webhook-server.ts` | **Issue-opened**: `handleIssueOpened` → spawnAgent with `onSessionId` → `sessionManager.saveSession`. **Comment**: `handleIssueComment` → `getSessionInfo` → `spawnAgentAndCollectResponse` with `resumeSessionId`. |
| `src/config/index.ts` | `config.sessionsFile` (e.g. `sessions.json`). |

---

## 2. Risks (Dual storage, session ID from stream, workspace path, backward compatibility)

| Risk | Description | Mitigation |
|------|-------------|------------|
| **Dual storage** | Repo#issue sessions live in **JSON file** (`SessionManager`, `config.sessionsFile`); task/agent sessions live in **DB** (`SessionRepository`, `sessions` table). Different keys (repo#issue vs session_id/project_id/task_id) and schemas. Risk: two sources of truth; confusion about which to use; data not synced. | Keep them separate: **file** = issue↔Cursor session mapping for resume (used by planning workflow, webhook, CLI); **DB** = task execution context (project/task/agent). Do not use `SessionRepository` for issue→session lookup. Code comments in `session-manager.ts` and `session.repository.ts` document this. |
| **Session ID from stream** | Issue-opened flow gets `sessionId` from agent stdout stream (`cursor-agent.service.ts`: parses `session_id` from stream; `onSessionId` callback). Planning workflow uses **pre-created** session ID (get-or-create activity) and does **not** receive sessionId from `getAgentResponseActivity` (it returns only `string`). Risk: if stream is delayed or agent never emits `session_id`, session may not be saved in webhook flow; in planning flow we persist the ID we created, so connect-session after agent is safe. | Webhook: fallback (e.g. wait 2s, then error). Optional (MEDIUM): have `getAgentResponseActivity` / `spawnAgentAndCollectResponse` return `sessionId` when available from stream so workflows can use the actual Cursor session ID if it differs. |
| **Workspace path** | `snapshotWorkspacePath` is stored in the JSON session file and passed to resume. Path can be **host vs container** (`mapWorkspacePath` in `workspace-path.ts`); if stored on host and used in Docker (or vice versa), path may be wrong. Path can also be **stale** if snapshot is moved/deleted. | Use resolved paths at use time where possible. Treat stored `snapshotWorkspacePath` as best-effort for resume; document in code/docs. `workspace-path.ts` already handles host↔container mapping; ensure callers pass the path that matches the current environment. |
| **Backward compatibility** | Old deployments may not have session activities registered; may use different session file location or no `SESSIONS_FILE` (defaults to `sessions.json` in cwd). Adding new fields to `SessionMapping` (e.g. `snapshotWorkspacePath`) is backward compatible if read as optional. | Session activities are additive; workflows that don’t call them are unchanged. Worker must be redeployed to register activities. Sessions file path is configurable via `SESSIONS_FILE`. Existing JSON files without new fields still parse (optional fields). |

---

## 3. Test Plan

| Area | Type | Scope |
|------|------|--------|
| **Session activities** | Unit | `session.activities.test.ts`: get-or-create returns existing vs new; connect calls `saveSession` with/without `snapshotWorkspacePath`; errors propagate. |
| **SessionManager** | Unit | `session-manager.test.ts`: load/save sessions, getSessionId, getSessionInfo, saveSession. |
| **Planning + session** | Integration | Run planning workflow with repo+issue; assert get-or-create runs before agent, connect runs after; assert same sessionId used for resume and persist. |
| **CLI session** | Integration | `session new --repo owner/repo --issue 1`, `session get`; assert session appears in sessions file and output. |
| **Webhook** | Regression | Issue-opened: session saved after agent start. Comment: existing session used as `resumeSessionId`; no duplicate session creation. |

---

## 4. Rollback

| Change | Rollback |
|--------|----------|
| **Worker** | Redeploy previous worker image/version that does not register session activities. Workflows that call them will fail until workflows are also reverted. |
| **Planning workflow** | Revert `planning.workflow.ts`: remove `getOrCreateSessionIdActivity` / `connectSessionToIssueActivity` and `resumeSessionId` usage; redeploy worker. |
| **CLI** | Revert `session.commands.ts` and CLI registration; no worker change. |
| **Webhook** | Revert `handleIssueOpened` / `handleIssueComment` session logic in `webhook-server.ts`; restart server. |

Recommendation: deploy worker and workflow together; rollback both if needed.

---

## 5. Current Implementation Status

- **Session activities**: Implemented in `session.activities.ts` (`getOrCreateSessionIdActivity`, `connectSessionToIssueActivity`).
- **Registration**: Registered in `main.worker.ts`.
- **Planning workflow**: Uses get-or-create **before** `getAgentResponseActivity`, passes `resumeSessionId`, then connect-session **after** agent.
- **CLI**: `session new`, `session get` in `session.commands.ts`.
- **Issue-opened flow**: Webhook `handleIssueOpened` spawns agent, saves session in `onSessionId` callback; no Temporal session activities in `issue-opened.workflow.ts` (agent spawn is in webhook).
- **Optional (MEDIUM)**: Have `getAgentResponseActivity` / `spawnAgentAndCollectResponse` return `sessionId` when available from stream.
- **Optional (MEDIUM)**: In agent-coordination (and any workflow with repo+issue), run get-or-create session before agent chat and connect after.
- **Optional (LOW)**: Additional unit tests for session activities and CLI.

---

## 6. Summary

Session handling is implemented for **planning workflow** (get-or-create → agent with resume → connect) and **CLI** (`session new` / `session get`). **Issue-opened** uses the webhook path with `onSessionId` and file-backed `SessionManager`. Risks (dual storage, session ID from stream, workspace path, compatibility) are documented with mitigations. Test plan and rollback steps are defined for safe rollout and revert.
