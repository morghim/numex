# Files to Inspect — Session Activities & Related

Table of all relevant files for session activities, planning workflow, CLI, and webhook flows. **New file**: `session.activities.ts`.

---

## Summary Table

| Category | File | Purpose |
|----------|------|--------|
| **Activities (new)** | `src/temporal/activities/session.activities.ts` | **NEW** — `getOrCreateSessionIdActivity`, `connectSessionToIssueActivity`; uses `SessionManager`. |
| **Activities tests** | `src/temporal/activities/__tests__/session.activities.test.ts` | Unit tests for session activities (get-or-create, connect, errors). |
| **Session persistence** | `src/services/session-manager.ts` | Repo#issue sessions: JSON file (`sessions.json`), `getSessionInfo`, `saveSession`. |
| **Session manager tests** | `src/services/__tests__/session-manager.test.ts` | Unit tests for `SessionManager`. |
| **DB sessions (different)** | `src/database/repositories/session.repository.ts` | Task/agent context (projectId, taskId, agentId) — not repo#issue. |
| **DB session tests** | `src/database/repositories/__tests__/session.repository.test.ts` | Tests for DB session repository. |
| **Types** | `src/types/index.ts` | `SessionMapping`, `SessionInfo` for repo#issue sessions. |
| **Paths** | `src/utils/paths.ts` | `getIssueKey(repo, issueNum)` for session key. |
| **Config** | `src/config/index.ts` | `config.sessionsFile` (e.g. `sessions.json`). |
| **Planning workflow** | `src/temporal/workflows/planning.workflow.ts` | Runs `getOrCreateSessionIdActivity` before agent, `connectSessionToIssueActivity` after; passes `resumeSessionId` to `getAgentResponseActivity`. |
| **Agent coordination** | `src/temporal/workflows/agent-coordination.workflow.ts` | Uses `task.sessionId` for `resumeSessionId`; no session activities (optional: add when repo+issue exist). |
| **Issue-opened workflow** | `src/temporal/workflows/issue-opened.workflow.ts` | Minimal workflow; agent spawn + session save in webhook. |
| **Worker** | `src/temporal/workers/main.worker.ts` | Registers `getOrCreateSessionIdActivity`, `connectSessionToIssueActivity`. |
| **Agent activity** | `src/temporal/activities/agent.activities.ts` | `getAgentResponseActivity` accepts `resumeSessionId`; calls `spawnAgentAndCollectResponse`. |
| **Cursor agent service** | `src/services/cursor-agent.service.ts` | `spawnAgentAndCollectResponse(prompt, path, { resumeSessionId })`. |
| **Agent service** | `src/services/agent.ts` | Same `resumeSessionId` option for agent spawn. |
| **CLI session** | `src/cli/commands/session.commands.ts` | `session new`, `session get` — create/get session and connect to issue. |
| **CLI session tests** | `src/cli/commands/__tests__/session.commands.test.ts` | CLI session command tests. |
| **Webhook server** | `src/webhook-server.ts` | Issue-opened: spawn agent, save session in `onSessionId`; comment: `getSessionInfo` → `spawnAgentAndCollectResponse` with `resumeSessionId`. |

---

## Quick Reference: New Session Activities

| File | Exports / Usage |
|------|------------------|
| `src/temporal/activities/session.activities.ts` | `getOrCreateSessionIdActivity(repo, issueNum)` → `{ sessionId, isNew, snapshotWorkspacePath? }`; `connectSessionToIssueActivity(repo, issueNum, sessionId, snapshotWorkspacePath?)` → `void`. |
| `src/temporal/workers/main.worker.ts` | Imports `session.activities.js`; registers both activities by name. |
| `src/temporal/workflows/planning.workflow.ts` | Calls get-or-create before `getAgentResponseActivity`, connect after; passes `sessionInfo?.sessionId` as `resumeSessionId`. |

---

## Related Documentation

- **Plan & risks**: `docs/SESSION_ACTIVITIES_PLAN.md` — full plan, risks, test plan, rollback.
- **Implementation status**: See section 5 in `SESSION_ACTIVITIES_PLAN.md`.
