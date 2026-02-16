# Issue #111: Extend agent coordination and planning (test/lint/build, automation, PR-ready + review)

**Type:** feature  
**Title:** Extend agent coordination and planning with full test/lint/build, automation events, and PR-ready + review

**Description:** Improve the agent coordination workflow and planning workflow so that: (1) all testing is covered and validated, (2) lint and build are explicit activities/steps where appropriate, (3) the flow is based on test/lint/build results before considering work done or marking PR ready, (4) the automation module can react to new events (e.g. PR lifecycle or internal workflow events), and (5) draft PRs can be marked "ready for review" and the review workflow can be started automatically when appropriate.

---

## 1. Files to inspect

Table of files for agent-coordination, build activities, planning, automation, webhooks, GitHub PR, worker, and config.

| Area | File | Purpose |
|------|------|--------|
| **Agent coordination** | `src/temporal/workflows/agent-coordination.workflow.ts` | Main workflow; Step 13 runs `runBuildChecksActivity(..., mode: 'tests-full')`; no explicit lint step; creates draft PR via `createDraftPullRequestActivity`. |
| **Activity proxies** | `src/temporal/workflows/agent-coordination/activity-proxies.ts` | Exposes `runBuildChecksActivity` from build activities; **add** `runLintActivity` proxy and (later) mark-PR-ready activity. |
| **Build activities** | `src/temporal/activities/build.activities.ts` | `runBuildChecksActivity(mode: 'check' \| 'tests-default' \| 'tests-full')`, `runLintActivity(workspacePath, timeoutMs)`. |
| **Build activity tests** | `src/temporal/activities/__tests__/build.activities.test.ts` | Unit tests for `runBuildChecksActivity`; add coverage for `runLintActivity` if used from workflow. |
| **Lint workflow** | `src/temporal/workflows/lint.workflow.ts` | Standalone lint workflow using `runLintActivity`; reference for wiring lint in agent-coordination. |
| **Planning workflow** | `src/temporal/workflows/planning.workflow.ts` | Plan → validate (`validatePlanActivity`) → save validation → create-issues; **no** build/lint/test steps today. |
| **Plan validation** | `src/temporal/activities/plan-validation.activities.ts` | `validatePlanActivity`, `savePlanValidationPendingActivity`; optional validation steps in planner. |
| **Automation registry** | `src/webhook/automation/registry.ts` | `GitHubEventAutomationRegistry`: `register(eventType, handler)`, `handle(eventType, req, res)`. |
| **Automation route handlers** | `src/webhook/automation/route-handlers.ts` | `registerAutomationHandlers(registry)` registers **only** `workflow_run` and `check_suite`. **Add** `pull_request` and (internal) `ready_for_review` if desired. |
| **Webhook routes** | `src/api/routes/webhook.routes.ts` | Single registry: PR, PR review, issues, issue_comment + `registerAutomationHandlers`. Dispatches by `X-GitHub-Event`. |
| **Workspace webhook routes** | `src/api/routes/workspace-webhook.routes.ts` | Same event registration pattern for workspace-scoped webhooks. |
| **PR handler** | `src/webhook/handlers/pull-request.handler.ts` | `handlePullRequest(repo, pr, action)`; handles opened/review; **no** "mark ready" or "start review" today. |
| **Worker** | `src/temporal/workers/main.worker.ts` | Registers workflows (agent-coordination, planning, lint, etc.) and activities (`runBuildChecksActivity`, `runLintActivity`, github activities). |
| **GitHub activities (PR)** | `src/temporal/activities/github-activities-pr-create.ts` | `createDraftPullRequestActivity`; **add** `markPullRequestReadyForReviewActivity` (or equivalent) calling `gh pr ready`. |
| **GitHub service** | `src/services/github.ts` | `createDraftPullRequest` (draft PR); **add** `markPrReadyForReview(repo, prNumber)` using GitHub API or `gh pr ready`. |
| **Config** | `src/config/index.ts` | Feature flags: `planValidationEnabled`, `enableCreateIssuesFromPlan`, etc.; **add** e.g. `enableAutoMarkPrReady` / `enablePrReviewOnReady` for safe rollout. |
| **Comment builders** | `src/temporal/workflows/agent-coordination/comment-builders.ts` | String helpers for workflow comments (start, completion, error, workspace instructions); used by agent-coordination workflow. |
| **Plan helpers** | `src/temporal/workflows/agent-coordination/plan-helpers.ts` | `determineIsShortTask`, `buildPlanLines`, `formatPlan`; used by agent-coordination for plan formatting. |
| **GitHub activities barrel** | `src/temporal/activities/github.activities.ts` | Re-exports from `github-activities-pr-create`, `github-activities-comments`, etc.; add export for mark-PR-ready when implemented. |
| **Webhook types** | `src/webhook/webhook.types.ts` | Minimal types for GitHub webhook payloads (`GitHubPullRequest`, `GitHubWebhookPayload`, etc.); used by PR handler and routes. |

---

## 2. Risks

Risks and mitigations for extending agent coordination and planning with lint/build, automation events, and PR-ready + review:

| Risk | Mitigation |
|------|-------------|
| **Lint/build time** | Lint and build add latency to agent-coordination and (if added) to planning. Use timeouts (e.g. existing 10m for build checks), optional lint step (feature flag or only when branch has code changes), and keep planning validation best-effort. |
| **Planner workspace failures** | Planning workflow runs in a planner workspace; running real build/lint/tests there may fail (no code, different env). Use optional validation step that can be disabled; or run in a dedicated "validation" workspace only when configured. |
| **Auto mark-ready vs team policy** | Automatically marking draft PR "ready for review" may conflict with team policy (e.g. require human sign-off first). Make auto mark-ready **opt-in** via config (e.g. `enableAutoMarkPrReady`) and gate on build/test/lint success. |
| **Event ordering** | Webhook events (e.g. `pull_request` action `ready_for_review`) can race with workflow steps. Design handlers to be idempotent; optional: use workflow signals or queue "mark ready" from within the workflow after checks pass. |

**Summary:** All four risks are addressable via feature flags, optional steps, timeouts, and idempotent handling. Default auto mark-ready off; default planning build/lint validation optional or off.

---

## 3. Test plan

Unit (lint proxy, mark-ready activity, `pull_request` handler), integration (workflow + webhook), and manual checks.

| Scope | What | Commands / expected results |
|-------|------|----------------------------|
| **Unit** | Lint proxy / activity | Add or extend test in `src/temporal/activities/__tests__/build.activities.test.ts` for `runLintActivity` (e.g. missing script, success path). Run: `npm test -- build.activities.test`. |
| **Unit** | Mark-PR-ready activity | New tests for `markPullRequestReadyForReviewActivity` (or equivalent): mock GitHub/gh; assert correct API call and success/error handling. Add under `src/temporal/activities/__tests__/` or in github.activities test. |
| **Unit** | `pull_request` handler (automation) | If new automation handler for `pull_request` is added: test in `src/webhook/automation/__tests__/` or `src/api/routes/__tests__/`; assert 202 and handler invoked. |
| **Unit** | Registry | Existing `src/webhook/automation/__tests__/registry.test.ts`; add test that `pull_request` / `ready_for_review` handler is registered when applicable. Run: `npm test -- registry.test`. |
| **Integration** | Workflow + webhook | Run agent-coordination workflow to completion (or mock activities); assert lint step runs when enabled and build/test gate behavior. Use existing patterns in `src/api/__tests__/integration/webhook.integration.test.ts` or Temporal test worker. |
| **Integration** | Webhook event → automation | Send `pull_request` (or `ready_for_review`) payload to webhook route; assert 202 and no unhandled errors. |
| **Manual** | E2E | Create issue → run agent-coordination → verify draft PR created → (when implemented) verify lint runs, then optional mark ready and review workflow trigger. |

**Quick reference — commands**

- **Unit:** `npm test` (all); `npm test -- build.activities.test` or `npm test -- registry.test` for specific suites.
- **Build:** `npm run build` (TypeScript).
- **Integration:** Use existing webhook/integration test patterns and Temporal test worker if needed; e.g. `npm test -- webhook.integration`.
- **Task state / GitHub sync:** Validate task state transitions and GitHub sync side-effects if configured (manual or existing E2E scripts).

---

## 4. Rollback

Feature flags and ordered code revert for safe rollback of Issue #111 changes.

| Step | Action |
|------|--------|
| **Feature flags** | Add `enableAutoMarkPrReady`, `enableAgentCoordinationLintStep`, `enablePlanningBuildValidation` (or similar) in `src/config/index.ts`. Default **off** for auto mark-ready; default **on** for lint step if low-risk. Use env vars e.g. `ENABLE_AUTO_MARK_PR_READY=false`, `ENABLE_AGENT_COORDINATION_LINT_STEP=false`, `ENABLE_PLANNING_BUILD_VALIDATION=false` to disable without code change. |
| **Ordered revert** | 1) Disable flags (env or config). 2) Remove lint step from `src/temporal/workflows/agent-coordination.workflow.ts`. 3) Remove mark-PR-ready activity call and optional API route. 4) Unregister new automation handlers in `src/webhook/automation/route-handlers.ts` and route registration. 5) Remove planning build/lint/test validation step from `src/temporal/workflows/planning.workflow.ts`. |
| **Deploy** | After revert, redeploy worker and webhook server; no DB migrations required for flag-only rollback. |

**Quick reference — rollback order:** Config flags → agent-coordination workflow (lint + mark-ready) → automation handlers → planning workflow validation → optional API route removal.

---

## 5. Plan (six areas)

Implementation plan covering: (1) agent coordination — explicit lint, optional build-only, gate PR on checks, mark PR ready; (2) planning — optional build/lint/test validation; (3) automation — register `pull_request` and `ready_for_review`; (4) mark-PR-ready activity + optional API route; (5) review workflow trigger on ready; (6) docs and tests.

1. **Agent coordination: explicit lint, optional build-only, gate PR on checks, mark PR ready**  
   - Add an explicit **lint** step (e.g. after Step 13 or between 13 and 13b): call `runLintActivity` from activity-proxies (add proxy if missing).  
   - Optionally add a build-only step (e.g. `runBuildChecksActivity(..., mode: 'check')`) before or after tests for clearer reporting.  
   - Gate "work done" / "mark PR ready" on: build + test + lint all passed (or configurable subset).  
   - When checks pass and config allows: call new **mark-PR-ready** activity to transition draft PR to "ready for review".

2. **Planning: optional build/lint/test validation**  
   - Add optional validation steps in planning workflow (e.g. after plan production): run build/lint/tests in planner workspace or dedicated validation workspace.  
   - Make it best-effort and non-blocking (same as plan validation): on failure or timeout, continue with plan; optionally include validation result in plan comment.  
   - Config flag to enable/disable (e.g. `enablePlanningBuildValidation`).

3. **Automation: register `pull_request` and `ready_for_review`**  
   - In `route-handlers.ts` (or equivalent), register a handler for `pull_request` that delegates to existing `handlePullRequest` or extends it (e.g. on action `ready_for_review`, trigger review workflow or internal event).  
   - If using an internal event `ready_for_review` (e.g. emitted by workflow), register a handler that can start review workflow or notify; wire from workflow via activity or API call.

4. **Mark-PR-ready activity + optional API route**  
   - Add `markPullRequestReadyForReviewActivity(repo, prNumber)` in `src/temporal/activities/` (e.g. `github.activities.ts` or `github-activities-pr-ready.ts`) calling GitHub API or `gh pr ready`.  
   - Register activity in worker; add proxy in agent-coordination activity-proxies; call from workflow when checks pass and config allows.  
   - Optional: add API route `POST /repos/:repo/pulls/:prNumber/ready` for manual or external trigger.

5. **Review workflow trigger on ready**  
   - When draft PR is marked ready (by activity or webhook), optionally start PR review workflow (e.g. `prReviewWorkflow`) or enqueue review.  
   - Reuse existing `handlePullRequest` / PR review handlers where possible; ensure idempotency.

6. **Docs and tests**  
   - Update `docs/WEBHOOK_COMMANDS.md` or automation docs if new events/commands are added.  
   - Add unit tests for new activities and handlers; extend integration test for workflow + webhook as in Test plan above.

**Checklist (six areas):** ① Agent coordination lint + build gate + mark PR ready · ② Planning optional build/lint/test validation · ③ Automation `pull_request` / `ready_for_review` · ④ Mark-PR-ready activity + optional API · ⑤ Review workflow trigger on ready · ⑥ Docs and tests.

---

## Summary of changes (for implementation)

- **Agent coordination:** Explicit lint step; optional build-only; gate PR completion on lint + build + test; mark-PR-ready activity when enabled.  
- **Planning:** Optional build/lint/test validation step (best-effort, configurable).  
- **Automation:** Register `pull_request` (and optionally `ready_for_review`) in automation route-handlers; handlers can trigger review or internal flows.  
- **New activity:** `markPullRequestReadyForReviewActivity`; optional API route for mark-ready.  
- **Config:** Feature flags for auto mark-ready, lint step, and planning validation.  
- **Tests:** Unit tests for lint proxy, mark-ready activity, `pull_request` handler; integration for workflow + webhook; manual E2E.

## How to test (concise)

- `npm test` — all unit tests pass.  
- `npm run build` — TypeScript build passes.  
- Run agent-coordination workflow (CLI or webhook) and confirm lint step runs and (when implemented) mark-ready and review trigger as expected.  
- Validate task state transitions and GitHub sync side-effects if configured.

## Risky / uncertain

- **Event ordering:** Webhook `pull_request` actions vs workflow completion — design for idempotency.  
- **Planner workspace:** Running real build/lint/test in planning may be fragile; keep optional and best-effort.
