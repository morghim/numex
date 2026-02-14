# Event-driven automation (Issue #88)

Event-driven automation layer for GitHub webhooks: factory-style registry, per-workspace enable/disable, and the first handler (action failure → create issue).

## Factory / registry

- **Registry:** `GitHubEventAutomationRegistry` in `src/webhook/automation/registry.ts` maps event types to route handlers.
- **Routes:** `webhook.routes.ts` and `workspace-webhook.routes.ts` dispatch by event type via the registry (no long if/else).
- **Handlers:** Registered for `workflow_run` and `check_suite`; new event types can be added by registering handlers without changing the router.

## Per-workspace config

- **Source:** Project config JSON (e.g. `project.config` from `getProjectByWorkspace`). Key: `automations.actionFailureToIssue` (boolean).
- **Missing or malformed:** Default to **disabled**. Safe parsing: invalid JSON, missing `automations`, or non-object → defaults (all automations off). Only `actionFailureToIssue === true` enables the automation; string `"true"`, number `1`, or any other value leaves it disabled.
- **Resolution:** Workspace webhook uses `workspaceContext.workspacePath`; global webhook uses `getProjectByGithubRepo(repo)` then that project’s workspace path.

## Payload types

- **Library:** `@octokit/webhooks-types`.
- **Used in handler:** `WorkflowRunCompletedEvent` for `workflow_run`, `CheckSuiteCompletedEvent` for `check_suite`. Payload differences between events are handled via these types.

## Code-problem heuristic

Used to avoid creating issues for non-code workflows (e.g. deploy, notify). **Start simple;** can be refined later.

- **workflow_run:** Consider “code problem” if the workflow **name** or **path** (case-insensitive) contains any of: `test`, `build`, `ci`, `lint`, `check`. Otherwise skip (no issue created).
- **check_suite:** Consider “code problem” when the **app name** (case-insensitive) contains any of the same keywords. If app name is empty and doesn’t match, skip.

**Examples (match):** `CI`, `Run Tests`, `.github/workflows/build.yml`. **Examples (no match, skip):** `Deploy to staging`, `Notify Slack`, empty app name.

Defined in `src/webhook/automation/handlers/action-failure-to-issue.handler.ts` (`CODE_PROBLEM_INDICATORS`, `looksLikeCodeProblem`).

## Duplicate issues (optional dedup)

To avoid creating multiple issues for the same failed run/suite, the handler supports optional dedup by run/check_suite id: we remember recent `(repo, run_id)` / `(repo, suite_id)` and skip creation if we already created an issue for that id. Implemented in-memory with a bounded cache; follow-up work could persist or tune TTL/size.
