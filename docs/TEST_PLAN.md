# Test Plan

This document defines the test strategy for: **unit tests for activities**, **integration for planning + CLI**, and **regression for webhook**.

---

## 1. Unit tests for activities

**Goal**: Verify each Temporal activity in isolation with mocked dependencies.

**Scope**:
- All activity modules under `src/temporal/activities/`
- Session activities (`getOrCreateSessionIdActivity`, `connectSessionToIssueActivity`)
- Agent, task, todo, file, github, validation, build, and other activities

**Test files** (under `src/temporal/activities/__tests__/`):
- `session.activities.test.ts` – session get-or-create and connect-to-issue
- `agent.activities.test.ts`
- `task.activities.test.ts`
- `todo.activities.test.ts`
- `file.activities.test.ts`
- `github.activities.test.ts`
- `validation.activities.test.ts`
- `build.activities.test.ts`
- `agent-workspace.activities.test.ts`
- `context-pack.activities.test.ts`
- `knowledge-base.activities.test.ts`
- `mcp-todo-sync.activities.test.ts`
- `scheduler.activities.test.ts`
- `subagent.activities.test.ts`
- (and other `*.activities.test.ts` in that folder)

**How to run**:
```bash
npm test -- activities
```
Or a single file:
```bash
npm test -- session.activities.test
```

**CI**: Run as part of `npm test` (full suite) or explicitly:
```bash
npm test -- --run src/temporal/activities
```

---

## 2. Integration for planning + CLI

**Goal**: Verify planning workflow contract (input/output, session usage) and CLI session commands work correctly.

**Scope**:
- **Planning workflow**: Input/output types, required fields, session flow (get-or-create session before agent, connect after).
- **CLI**: Session commands (`session new`, `session get`) options, validation, and output shape.
- **Integration**: Types and flow expectations so planning + session activities + CLI stay aligned.

**Test files**:
- **Planning workflow**  
  `src/temporal/workflows/__tests__/planning.workflow.test.ts`  
  - `PlanningWorkflowInput` / `PlanningWorkflowOutput` types  
  - Required fields: `workspacePath`, `prompt`; optional: `taskId`, `githubIssueNumber`, `issueDetails`, `projectId`  
  - Session flow: when `githubRepo` and `githubIssueNumber` exist, workflow uses `getOrCreateSessionIdActivity` before agent and `connectSessionToIssueActivity` after.
- **CLI session**  
  `src/cli/commands/__tests__/session.commands.test.ts`  
  - Command structure (`session` / `s`, `new`, `get`)  
  - Options: `--repo`, `--issue`, `--workspace`, `--json`  
  - Output shape for `session new` (e.g. `sessionId`, `isNew`, `repo`, `issueNum`)

**How to run**:
```bash
# Planning workflow tests
npm test -- planning.workflow.test

# CLI session tests
npm test -- session.commands.test

# All planning + CLI related
npm test -- planning
npm test -- session.commands
```

**CI**: Include in default `npm test`; for a focused integration run:
```bash
npm test -- --run planning workflow
npm test -- --run session.commands
```

---

## 3. Regression for webhook

**Goal**: Prevent regressions in GitHub webhook handling: signature verification, event routing, and status codes.

**Scope**:
- **Unit**: Webhook route handler (events, validation, 200/202/401/400).
- **Integration**: Full request/response with real route stack and signature verification.
- **Regression suite**: Fixed set of cases run on every change to webhook or verification logic.

**Test files**:
- `src/api/routes/__tests__/webhook.routes.test.ts` – unit tests for webhook routes (ping, issues, issue_comment, pull_request, invalid signature, missing headers).
- `src/api/__tests__/integration/webhook.integration.test.ts` – integration tests with signature verification, ping, issue labeled, PR, issue comment, error handling.
- `src/utils/__tests__/webhook-verification.test.ts` – signature verification utility.

**Regression cases** (must keep passing):
- Ping: 200, body `status: 'ok'`, `message: 'pong'`.
- Issues opened: 200, no workflow start.
- Issues labeled with trigger (e.g. `ready`): 202, `startAgentWorkflowForIssue` called.
- Issues labeled with non-trigger: 200, status ignored, workflow not started.
- Pull request opened: 202, `handlePullRequest` called.
- Issue comment created: 202, `handleIssueComment` called.
- Invalid signature: 401.
- Missing signature: 401 or 500 (body parsing).
- Missing event header: 400 or 500.
- Unknown event: 200 with status ignored.

**How to run**:
```bash
# All webhook-related tests (unit + integration + verification)
npm run test:webhook

# Or via vitest filter
npm test -- webhook
```

**CI**: Run webhook regression on every commit that touches webhook or verification:
```bash
npm run test:webhook
```

---

## Summary

| Area              | Type        | Command / location |
|-------------------|------------|---------------------|
| Activities        | Unit       | `npm test -- activities` |
| Planning workflow | Unit/types | `npm test -- planning.workflow.test` |
| CLI session       | Unit       | `npm test -- session.commands.test` |
| Webhook           | Unit + integration + regression | `npm run test:webhook` or `npm test -- webhook` |

**Full suite**: `npm test` runs all of the above.
