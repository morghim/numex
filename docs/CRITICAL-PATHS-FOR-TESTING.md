# Most Critical Paths to Add Testing

Prioritized by: **user impact**, **correctness risk**, and **current coverage gap**.

---

## 1. **Plan validation service & repository** (Highest priority)

**Path:** `/approve-plan` / `/reject-plan` → `planValidationService.updateResult()` → DB → gates `create-issues-from-plan`.

**Why critical:**
- Directly controls whether GitHub issues are created from a plan (Issue #90).
- Wrong result (e.g. treating rejected as approved) creates issues that should not exist.
- `getOrSetWithTimeout` implements timeout/skip behavior (`approve` / `reject` / `skip-create`); misbehavior changes product semantics.

**Current coverage:**
- **plan-validation.service.ts** – **no unit tests**
- **plan-validation.repository.ts** – **no unit tests**
- Only covered indirectly via mention-command.handler (mocked) and plan-validation/create-issues-from-plan activities (mocked).

**Recommendation:** Add `plan-validation.service.test.ts` (with mocked DB or in-memory DB) and `plan-validation.repository.test.ts` (with test DB): `savePending`, `updateResult`, `getOrSetWithTimeout` (pending → timeout behavior, approve/reject/skip-create).

---

## 2. **startAgentWorkflowForIssue (workflow.handler)**

**Path:** Webhook commands (`/fix`, `/implement`, etc.) → `startAgentWorkflowForIssue()` → resolve project/workspace → find/create task → start Temporal agent coordination workflow.

**Why critical:**
- Single entry point for all “run agent on this issue” flows.
- Resolves workspace from `providedWorkspacePath` or `config.workspacePath`, then falls back to `getProjectByGithubRepo(repo)`.
- Creates task if missing; wrong project or missing task causes workflow to not start or run in wrong workspace.

**Current coverage:**
- **workflow.handler.ts** – **no direct unit tests**
- Only exercised indirectly in fix/implement command tests (handler is mocked).

**Recommendation:** Add `workflow.handler.test.ts`: project not found (throw), project found by workspace, project found by repo, task exists vs created, and that Temporal workflow is started with expected args.

---

## 3. **Command-run deduplication and lifecycle**

**Path:** Mention command handler → `commandRunService.getByKey()` (skip if already processed) → `start()` → handler → `markDone()` / `markFailed()`.

**Why critical:**
- Prevents duplicate runs for the same command (e.g. double /plan).
- `getByKey` / `start` / `markDone` / `markFailed` must stay consistent so status and “already processed” are correct.

**Current coverage:**
- **command-run.service** and **command-run.repository** already have tests.

**Recommendation:** Review existing tests; if they don’t cover “same key → getByKey returns existing → no second start” and “markFailed then getByKey” behavior, add those scenarios.

---

## 4. **Workspace-webhook event dispatch**

**Path:** `POST /api/:workspace_name/github/event` → validate workspace → verify signature → parse event → dispatch to handlers (e.g. `handleMentionCommandFromIssueComment`, PR/issue handlers).

**Why critical:**
- All workspace-specific GitHub events go through this route.
- Bugs in workspace resolution, signature verification, or event routing can drop or misroute events.

**Current coverage:**
- **workspace-webhook.routes** – **~22%**; one test (404 when workspace has no project).
- No tests for: valid workspace + valid signature + event type routing (e.g. issue_comment → mention handler), or 400 when signature invalid.

**Recommendation:** Add tests: valid workspace + valid signature + `issue_comment` with command → mention handler called; invalid signature → 401/403; missing `X-GitHub-Event` → 400.

---

## 5. **Auth middleware & token validation**

**Path:** API requests → `authenticate` middleware → validate Bearer/cookie token → attach user to request or reject.

**Why critical:**
- Protects all authenticated API routes; bypass or wrong user leads to privilege issues.

**Current coverage:**
- **auth.middleware** – has tests (valid token, cookie, reject invalid, etc.).

**Recommendation:** Keep as-is; ensure auth.middleware tests stay green and cover any new auth flows.

---

## 6. **Webhook signature verification**

**Path:** Incoming GitHub webhook → raw body + `X-Hub-Signature-256` → `verifyGitHubWebhook()` → reject or proceed.

**Why critical:**
- Prevents forged webhook payloads; if verification is skipped or wrong, attackers can trigger workflows.

**Current coverage:**
- **webhook-verification.ts** – has solid unit tests (valid/invalid signature, format, timing-safe comparison).

**Recommendation:** No new tests needed unless behavior or config (e.g. “no secret”) changes.

---

## 7. **Planning workflow → create-issues gate**

**Path:** Planning workflow completes → `savePending` (validation `pending`) → human approves/rejects or timeout → `createIssuesFromPlanActivity` calls `getOrSetWithTimeout` → only runs when result is `approved`.

**Why critical:**
- End-to-end gate for “create issues from plan”; logic is in plan-validation service/repo and create-issues-from-plan activity.

**Current coverage:**
- create-issues-from-plan activity: tested with mocked `planValidationService`.
- Planning workflow: contract/type tests only, no full run.

**Recommendation:** Highest impact is adding tests for **plan-validation service & repository** (item 1). Optionally add an integration test that runs planning workflow + create-issues with test DB and mocked GitHub.

---

## Summary table

| Priority | Path / component              | Why critical                          | Current tests              | Action                          |
|----------|--------------------------------|----------------------------------------|----------------------------|---------------------------------|
| 1        | Plan validation service + repo| Gates create-issues; timeout behavior  | None                       | Add service + repo unit tests   |
| 2        | startAgentWorkflowForIssue    | Entry for all agent-on-issue commands  | None (handler mocked)      | Add workflow.handler tests     |
| 3        | Command-run dedupe/lifecycle  | Prevents duplicate command runs       | Yes                        | Review; add edge cases if needed|
| 4        | Workspace-webhook dispatch    | All workspace GitHub events           | One test (404)             | Add routing + signature tests   |
| 5        | Auth middleware               | Protects API                           | Yes                        | Keep covered                    |
| 6        | Webhook signature             | Prevents forged webhooks               | Yes                        | Keep covered                    |
| 7        | Planning → create-issues gate | E2E gate for plan → issues             | Activity mocked; no E2E    | After 1: optional E2E test     |

**Suggested order of work:** (1) Plan validation service + repository, (2) workflow.handler (startAgentWorkflowForIssue), (3) workspace-webhook routing and signature tests.
