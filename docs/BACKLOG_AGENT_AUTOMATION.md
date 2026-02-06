# Backlog Agent Automation (Issue #76)

Agent-driven automation for manual backlog steps: backlog items are turned into tasks and the existing **agent coordination workflow** is started (same path as the task scheduler). No new agent-spawning logic; the workflow orchestrates prepare → start agent workflow.

**Implementation:** A “prepare task for backlog item” activity (project/task resolution in `backlog-processor.activities.ts`) returns `{ workspacePath, taskId }`; the backlog workflow calls it then `startAgentCoordinationWorkflowActivity` when agent automation is enabled. Optional feature flag `BACKLOG_AGENT_AUTOMATION_ENABLED` (and body/CLI) enables safe rollout; default is off.

## What is automated

- **Workflow:** For each backlog item (when agent automation is enabled):
  1. Sync backlog from GitHub Project.
  2. For each item: move issue to "In Progress", then:
     - **Prepare:** Resolve project by repo, get or create task by issue number (`prepareTaskForBacklogItemActivity`).
     - **Start agent workflow:** Call `startAgentCoordinationWorkflowActivity` with `{ workspacePath, taskId }` (same activity used by the task scheduler).
  3. Activities do **not** call other activities; the **workflow** calls prepare then start-agent-workflow.

- **Observability:** Workflow ID and run ID are returned by the API/CLI; Temporal UI and logs show workflow/activity runs.

## How to trigger

| Trigger | How |
|--------|-----|
| **API** | `POST /api/backlog/process` with body `{ projectId, owner }`. Optional: `agentAutomationEnabled: true` or set env `BACKLOG_AGENT_AUTOMATION_ENABLED=true`. |
| **CLI** | `backlog-processor start` or `backlog-processor run` with `[--project-id ID] [--owner OWNER] [--agent-automation]` or set `BACKLOG_AGENT_AUTOMATION_ENABLED=true`. |
| **Scripts** | `scripts/start-backlog-processor.ts`, `scripts/auto-backlog-processor.ts` start `processBacklogWorkflow`; set `BACKLOG_AGENT_AUTOMATION_ENABLED=true` for agent automation. |

## Feature flag

- **Env:** `BACKLOG_AGENT_AUTOMATION_ENABLED=true` turns on agent automation for that run (API and CLI).
- **Body/CLI:** Request body `agentAutomationEnabled: true` or CLI `--agent-automation` overrides (when set, automation is on for that request).
- When off (default), the backlog workflow uses the legacy path: `processBacklogItem` activity per item (no agent coordination workflow).

## Feature flag off / Revert (safe rollout)

- **Default is off:** Agent automation is **disabled** unless you explicitly enable it (env, body, or CLI). New deployments and existing calls that do not set the flag use the legacy path.
- **To turn off:** Do not set `BACKLOG_AGENT_AUTOMATION_ENABLED` (or set it to anything other than `'true'`). Do not send `agentAutomationEnabled: true` in the request body or use `--agent-automation` on the CLI. Existing backlog runs will continue to completion; new runs will use the legacy path.
- **To revert after enabling:** Unset the env var (`unset BACKLOG_AGENT_AUTOMATION_ENABLED` or remove it from your environment). Stop passing `agentAutomationEnabled: true` in API requests and `--agent-automation` on the CLI. No code revert is required; the same code path supports both modes.

## Concurrency and "no project for repo" (mitigations)

- **Concurrency:** Items are processed **sequentially** in a single workflow run. After each item the workflow runs `sleep('2s')` before the next, so agent coordination workflows are not all started at once. This limits concurrent agent runs per backlog run. For stricter limits across the system, the task scheduler’s `maxConcurrentTasks` (and running workflows) still apply.
- **No project for repo:** If `prepareTaskForBacklogItemActivity` fails (e.g. "Project not found for repo \<repo\>"), the workflow **catches the error**, increments the **failed** count, moves the issue back to **backlog** via `updateIssueStatus`, and **continues** with the next item. The run does not abort; the result’s `processed` / `completed` / `failed` counts reflect success and failure. Ensure projects exist for repos you add to the backlog, or those items will be skipped and left in backlog.

## Code references

- Workflow: `src/temporal/workflows/backlog-processor.workflow.ts`
- Prepare activity: `src/temporal/activities/backlog-processor.activities.ts` → `prepareTaskForBacklogItemActivity`
- Start agent workflow: `src/temporal/activities/scheduler.activities.ts` → `startAgentCoordinationWorkflowActivity`
- API: `src/api/routes/backlog.routes.ts` (POST `/api/backlog/process`)
- CLI: `src/cli/commands/backlog-processor.commands.ts` (`backlog-processor start`)
