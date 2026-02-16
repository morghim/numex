# Issue #90: Discovery-to-Execution Epic

Epic: **Discussion → Q&A (agent) → Plan → Validate → Create issues/tasks → Execute**.

This doc captures design decisions and **unchanged** areas for the epic.

---

## Target flow

The intended end-to-end flow (when all epic features are enabled):

1. **Discussion** — Q&A in issue comments (agent replies to non-command comments). Users clarify scope until ready to plan.
2. **Trigger** — User runs e.g. `/proceed-to-plan` (webhook comment or CLI `workflow discovery`). Explicit “done with discussion, proceed to planning.”
3. **Plan** — Existing planner (same as `/plan`); produces plan and internal/MCP todos.
4. **Validation** *(new)* — Plan validation (automated and/or human: `validatePlanActivity`, optional timeout, `/approve-plan` / `/reject-plan`). Result stored; create-issues gated on approval.
5. **Create issues/tasks from plan** *(new)* — When validation approved: create GitHub issues and/or tasks from plan items; link to parent issue.
6. **Execution** — Existing todo-loop / agent-coordination; work proceeds on the created issues/tasks.

Summary: **Discussion (Q&A in issue comments) → trigger (e.g. `/proceed-to-plan`) → plan (existing planner) → validation (new) → create issues/tasks from plan (new) → execution (existing todo-loop/agent-coordination).**

---

## Phases

The epic is structured in four phases:

| Phase | Description |
|-------|-------------|
| **(1) Discussion & trigger** | Q&A in issue comments (optional agent); user triggers planning with e.g. `/proceed-to-plan` (webhook or CLI). Separates “discussion” from “planning” so the plan runs only when the user is ready. |
| **(2) Plan validation** | After the plan is produced: automated validation (`validatePlanActivity`) and/or human validation (timeout, `/approve-plan`, `/reject-plan`). Result stored in `plan_validations`; used to gate the next phase. |
| **(3) Create issues/tasks from plan** | When validation is approved: create GitHub issues and/or MCP tasks from plan items; link to parent issue. Gated on validation result (and timeout/skip config). |
| **(4) Orchestration** | Existing execution: todo-loop and agent-coordination work on the created issues/tasks. No new orchestration workflow; planning workflow chains plan → validate → save storage → optionally create-issues, then execution proceeds as today. |

---

## Scope creep (build order)

To limit scope creep, the epic is built **in order**: (1) **discussion + trigger** → (2) **validation** → (3) **create issues** → (4) **orchestration**. Each phase depends on the previous; no phase is skipped. Implementation follows this order: discussion (Q&A in issue comments) and `/proceed-to-plan` (and CLI discovery) first; then plan validation activity and storage; then create-issues-from-plan activity gated on validation; orchestration is the existing todo-loop/agent-coordination with no new workflow. This keeps the scope bounded and avoids building execution changes before the trigger and validation are in place.

### Implementation order (11 steps)

| Step | Description |
|------|-------------|
| 1 | **Discussion** — Route non-command issue comments to Q&A agent (`handleIssueComment` in `issue-comment.handler.ts`); webhook routes call it when `enableDiscussionQa` and no mention-command. |
| 2 | **/proceed-to-plan** — Add trigger in webhook helpers (`parseMentionCommand`, `stripMentionAndCommand`) and mention-command handler (dispatch to `handlePlanCommand`). |
| 3 | **Plan validation activity + storage** — `validatePlanActivity` (second model); `plan_validations` table; `savePlanValidationPendingActivity`; decision + reason stored. |
| 4 | **Gate on validation** — Create-issues only when validation result is approved; `getOrSetWithTimeout` in create-issues activity; optional human validation (timeout, `/approve-plan`, `/reject-plan`). |
| 5 | **Create-issues-from-plan activity** — Create GitHub issues from plan todos (reuse `createIssueAndAddToBacklog` or `createIssue`); link to parent issue; idempotency by parent + title. |
| 6 | **Wire into planning workflow** — Planning workflow: after plan → validate → save pending → when `createIssuesAfterPlan`, call `createIssuesFromPlanActivity`. |
| 7 | **CLI command for discovery flow** — `workflow discovery --repo <repo> --issue <number>`; same flow as webhook (create/find task, start planning workflow with `createIssuesAfterPlan`). |
| 8 | **Optional labels/config** — e.g. `PROCEED_TO_PLAN_LABEL`; add label to issue when `/proceed-to-plan` used. |
| 9 | **Feature flags and validation timeout/skip** — `ENABLE_DISCUSSION_QA`, `ENABLE_PLAN_VALIDATION`, `ENABLE_CREATE_ISSUES_FROM_PLAN`; `PLAN_VALIDATION_TIMEOUT_MS`, `PLAN_VALIDATION_SKIP_IF_TIMEOUT`. |
| 10 | **Idempotency** — Reuse command-run key for `/proceed-to-plan` (same as `/plan`); no duplicate planning unless force; duplicate issues avoided by parent link + title. |
| 11 | **Docs and tests** — Issue #90 doc (this file), unit tests (validation activity, create-issues-from-plan, trigger parsing), E2E description, help text. |

Step 7 is the **CLI command for discovery flow**; steps 8–9 are **optional config** (labels, feature flags/timeout); steps 10–11 are **idempotency** and **docs/tests**.

**Ready-to-work tasks (no incomplete dependencies):** When building in the order above, each step becomes ready as soon as its predecessors are done. The work items with no blocking dependencies at their turn are: **discussion phase** (step 1), **/proceed-to-plan trigger** (step 2), **plan validation activity** (step 3), **gate on validation** (step 4), **create-issues-from-plan activity** (step 5), **wire into planning workflow** (step 6), **CLI command for discovery flow** (step 7), **optional config** (steps 8–9: labels, feature flags/timeout), **idempotency** (step 10), **docs/tests** (step 11). Optional/follow-on items that can be picked up when ready: **optional Q&A agent config** (e.g. separate discussion agent type), **help text** for the discovery command and flow, **parent workflow** that chains discussion → plan → validate → create → execution as a single entry point.

---

## Current state (baseline)

**Issue-opened flow:** `/plan` → `planningWorkflow` → internal todos only.

- No discussion phase (no Q&A in issue comments before planning).
- No plan validation step (no approval/rejection or timeout before create-issues).
- No GitHub issues created from the plan (only internal/MCP todos from the planning workflow).

The epic adds: discussion + trigger → validation → create-issues-from-plan, while keeping the existing `/plan` path unchanged so disabling new features restores this baseline.

---

## User access: CLI and Webhook

Users can start the discovery-to-execution flow (discussion → plan → validate → create issues → execute) from two entry points:

| Entry point | How | Reference |
|-------------|-----|-----------|
| **Webhook** | Comment on a GitHub issue: `@numrh-saas /proceed-to-plan` (after optional Q&A). Same planning workflow as `/plan`; validation and create-issues apply when enabled. | [WEBHOOK_COMMANDS.md](WEBHOOK_COMMANDS.md) — `/proceed-to-plan` |
| **CLI** | Run from terminal: `npm run cli workflow discovery --repo <owner/repo> --issue <number>` (optional `--workspace <path>`). Same flow as webhook: creates/finds task, starts planning workflow; validation and create-issues when implemented. | `src/cli/commands/workflow.commands.ts` — `workflow discovery` |

Both paths use the same planning workflow and (when enabled) validation and create-issues-from-plan; only the trigger differs (comment vs CLI).

**Help text and docs:** The CLI command `workflow discovery` has a description and option help (`--repo`, `--issue`, `--workspace`); run `npm run cli workflow discovery --help` for usage. The discovery-to-execution flow is documented in this file and in [WEBHOOK_COMMANDS.md](WEBHOOK_COMMANDS.md) (`/proceed-to-plan`, CLI entry).

**Consideration: Parent workflow (single entry point)** — A single workflow that chains discussion → plan → validate → create → execution as one entry point was considered. **Outcome:** Keep the current design: two entry points (webhook and CLI) each invoke the existing planning workflow; discussion happens in issue comments (webhook) or is skipped (CLI); plan → validate → create-issues are already chained inside the planning workflow. A separate “parent” workflow that would run discussion then plan then validate then create then execution in one orchestrated run is **optional follow-on** work (see Ready-to-work tasks). No implementation change for this consideration.

**Webhook flow (implemented):** Comment on issue → Q&A (when enabled) → `@numrh-saas /proceed-to-plan` → plan → validate → create issues → execution. Routes (`webhook.routes.ts`, `workspace-webhook.routes.ts`) and handlers support `/proceed-to-plan`: `parseMentionCommand` and `mention-command.handler` dispatch it to `handlePlanCommand` (same as `/plan`).

---

## Discussion phase and “proceed to planning” trigger

- **Discussion phase:** When `ENABLE_DISCUSSION_QA` is not `false`, non-command issue comments are routed to `handleIssueComment` (Q&A agent). Users can ask questions in the issue and get agent replies until they are ready to plan. Set `ENABLE_DISCUSSION_QA=false` to ignore non-command comments (mention-command only mode).
- **“Proceed to planning” trigger:** Comment `@numrh-saas /proceed-to-plan` runs the same planning workflow as `/plan`. Use it when discussion is done and you want to generate the plan. See [WEBHOOK_COMMANDS.md](WEBHOOK_COMMANDS.md).
- **Optional discussion / Q&A agent type:** Set `DISCUSSION_AGENT_TYPE` (e.g. `discussion`, `qa`) to use that agent type for agent resolution during Q&A. When set, `handleIssueComment` calls `agentService.getAgentByType(workspacePath, config.discussionAgentType)`; if an agent is found it is used for resolution (planning continues to use the planner agent type). Omit to use default Q&A behavior.
- **Optional issue label:** Set `PROCEED_TO_PLAN_LABEL` (e.g. `ready-for-planning`) to add that label to the issue when `/proceed-to-plan` is used. Omit to skip.

---

## Feature flags

Issue #90 adds three feature flags; **`/plan` is unchanged**: it still runs the same planning workflow. New behavior (discussion Q&A, plan validation, create-issues-from-plan) is additive and gated so disabling flags restores prior behavior.

| Env | Config | Effect when `false` (or unset for create-issues) |
|-----|--------|---------------------------------------------------|
| `ENABLE_DISCUSSION_QA` | `config.enableDiscussionQa` | Non-command issue comments are ignored; no Q&A agent. |
| `ENABLE_PLAN_VALIDATION` or `PLAN_VALIDATION_ENABLED` | `config.planValidationEnabled` | Plan validation activity returns approved immediately; no second-model validation. |
| `ENABLE_CREATE_ISSUES_FROM_PLAN` | `config.enableCreateIssuesFromPlan` | Workflow does not run create-issues-from-plan; only MCP todos from plan. |
| `DISCUSSION_AGENT_TYPE` | `config.discussionAgentType` | Optional. When set (e.g. `discussion`, `qa`), Q&A phase uses this agent type for resolution (`getAgentByType`). Planner remains used for planning. Omit for default. |

**Validation timeout/skip:** `PLAN_VALIDATION_TIMEOUT_MS` (default 24h) is how long to wait for human approval before applying skip behavior. `PLAN_VALIDATION_SKIP_IF_TIMEOUT` can be `approve` (treat as approved, run create-issues), `reject` (treat as rejected), or `skip-create` (default): do **not** run create-issues and post a comment on the issue explaining that validation timed out and how to approve and run create-issues later (e.g. `/approve-plan` then CLI `workflow create-issues-from-plan`).

**Human validation path:** In addition to automated validation (`validatePlanActivity`), humans can set the result via **comments** `@numrh-saas /approve-plan` or `@numrh-saas /reject-plan` (handled in `mention-command.handler.ts`; calls `planValidationService.updateResult`). If no human result is set before the timeout, **timeout config** applies: `getOrSetWithTimeout` in `plan-validation.repository.ts` uses `config.planValidationTimeoutMs` and `config.planValidationSkipIfTimeout` to compute and store the result (approve | reject | skip-create). So: feature flags gate discussion, validation, and create-issues; validation timeout config + human comments complete the validation path.

**Human validation latency (risk and mitigation):** Relying on human approval can add latency—reviewers may respond slowly or forget. **Mitigations:** (1) **Timeout** — `PLAN_VALIDATION_TIMEOUT_MS` ensures the system does not block indefinitely; after the timeout, `getOrSetWithTimeout` applies the configured skip behavior. (2) **Skip-create (default)** — With `PLAN_VALIDATION_SKIP_IF_TIMEOUT=skip-create`, create-issues does not run on timeout; a comment is posted explaining that validation timed out and how to approve later (e.g. `/approve-plan` then re-run create-issues via CLI). (3) **Optional reminder** — A reminder comment (e.g. shortly before timeout) can be added as a future enhancement to nudge reviewers. See **Future enhancements** below.

All default to enabled (no env or env not `false`). Set any to `false` to disable that part of the discovery-to-execution flow. `/plan` and `/proceed-to-plan` both use the same handler and workflow; only the optional label differs for `/proceed-to-plan`.

---

## Gaps covered (open design questions — closed)

The following design questions are **closed** by the decisions in this doc and related implementation. No open design questions remain for the epic scope.

| Question / gap | Resolution (where covered) |
|----------------|----------------------------|
| How do users trigger the discovery-to-execution flow? | **User access: CLI and Webhook** — Webhook: `@numrh-saas /proceed-to-plan`; CLI: `workflow discovery --repo/--issue`. |
| How is discussion separated from planning? | **Discussion vs planning** (Design decisions) — Clear trigger (`/proceed-to-plan`), optional label/state. |
| Where is validation result stored and how do we gate create-issues? | **Validation blocking** (Design decisions) — `plan_validations` table, timeout/skip env; workflow/activity gates create-issues on result. See [PLAN_VALIDATION.md](PLAN_VALIDATION.md). |
| Human vs automated validation? | Automated: `validatePlanActivity`; human: `/approve-plan`, `/reject-plan` comments; optional timeout and skip-if-timeout config. |
| How do we create GitHub issues from the plan? | Create-issues activity when validation approved; use existing backlog service; config (e.g. `createGitHubIssuesFromPlan`). |
| How to avoid duplicate issues from the plan? | **Duplicates** (Design decisions) — Idempotency by title/label or parent link. |
| How to limit scope creep? | **Scope creep** (Design decisions) — Build order: discussion + trigger → validation → create issues → orchestration. |
| What if discussion Q&A cost is a concern? | **Q&A cost** (Design decisions) — Accepted as-is or mitigated via config (e.g. disable `ENABLE_DISCUSSION_QA`). |
| Which API for creating sub-issues? | **Backlog API** (Design decisions) — Existing backlog service; create with non-existing `issueNumber` (e.g. 0) + title/body. |

---

## Create-issues (from plan)

**Implemented:** The create-issues-from-plan activity (`src/temporal/activities/create-issues-from-plan.activities.ts`) resolves the project via `projectService.getProjectByWorkspace(workspacePath)`. It uses the existing backlog service for new sub-issues: when the project has a GitHub Project (`githubProjectNumber`), it calls `githubProjectBacklogService.createIssueAndAddToBacklog` with **non-existing `issueNumber: 0`** plus `title` and `body` (body includes `Parent: #parentIssueNumber`). When there is no project number, it falls back to `githubService.createIssue(repo, title, body)`. Plan items come from `todoService.getTodosByTask` (todos created by the planning workflow). Creation is gated on validation approval (see Validation storage).

---

## MCP vs GitHub

**MCP todos** come from the existing planning workflow activity: `createTodosFromPlanActivity` (in `planningWorkflow`) creates todos from the plan and links them to the task; they are available via the MCP todo server by `taskId`. No separate “create MCP todos from plan” step is needed.

**GitHub issues** are created when validation is approved and config allows it. Config `createGitHubIssuesFromPlan` (env `CREATE_GITHUB_ISSUES_FROM_PLAN`) controls whether to create GitHub issues from plan todos: `true` = always create when validation approved; `false` = never (MCP todos only); unset = **default true when project has `githubProjectNumber`** (so by default we create GitHub issues only when the project has a GitHub Project). The create-issues-from-plan activity reads this config and, when it disallows GitHub creation, returns `created: 0`, `reason: 'github_issues_disabled'` without creating any issues.

---

## E2E: Full path from discussion to execution

**Full flow (when all features enabled):** **Discussion → Trigger → Plan → Validate → Create issues → Execute.**

| Step | Description | Code / entry point | Tests |
|------|-------------|--------------------|-------|
| 1. **Discussion** | Q&A in issue comments; agent replies to non-command comments. | `handleIssueComment` in `issue-comment.handler.ts`; webhook routes when `enableDiscussionQa` and no mention-command. | — |
| 2. **Trigger** | User runs `/proceed-to-plan` (webhook) or `workflow discovery` (CLI). | `parseMentionCommand` / `mention-command.handler.ts` → `handlePlanCommand`; CLI `workflow.commands.ts` discovery. | `webhook.helpers.test.ts` (trigger parsing); `mention-command.handler.test.ts` (dispatch to handlePlanCommand, /proceed-to-plan). |
| 3. **Plan** | Planning workflow runs; planner produces plan; MCP todos created. | `planningWorkflow` in `planning.workflow.ts`; `createTodosFromPlanActivity`. | `planning.workflow.test.ts` (input/output, `createIssuesAfterPlan`). |
| 4. **Validate** | Plan validated; result stored. | `validatePlanActivity` → `savePlanValidationPendingActivity` in `planning.workflow.ts`; human `/approve-plan` / `/reject-plan` via `planValidationService.updateResult`. | `plan-validation.activities.test.ts`; `mention-command.handler.test.ts` (/approve-plan, /reject-plan). |
| 5. **Create issues** | When approved and `createIssuesAfterPlan`, create GitHub issues from plan. | `createIssuesFromPlanActivity` in `planning.workflow.ts` (gated on `getOrSetWithTimeout`). | `create-issues-from-plan.activities.test.ts`. |
| 6. **Execution** | Todo-loop / agent-coordination on created issues/tasks. | Existing execution paths. | — |

**Full path (narrative, when all features enabled):**

1. **Discussion** — User comments on a GitHub issue (non-command). If `ENABLE_DISCUSSION_QA` is not `false`, `handleIssueComment` runs (Q&A agent) and posts a reply. Repeat until ready to plan.
2. **Trigger** — User runs **webhook:** `@numrh-saas /proceed-to-plan` in a comment, or **CLI:** `npm run cli workflow discovery --repo <owner/repo> --issue <number>` (optional `--workspace <path>`). Both invoke `handlePlanCommand` (webhook) or the discovery command action (CLI), which creates/finds the task and starts `planningWorkflow` with `createIssuesAfterPlan: config.enableCreateIssuesFromPlan`.
3. **Plan** — `planningWorkflow` runs: planner agent produces a plan; `createTodosFromPlanActivity` creates MCP todos linked to the task.
4. **Validate** — `validatePlanActivity` runs; result (approved/rejected) is stored via `savePlanValidationPendingActivity`. Human can override via `/approve-plan` or `/reject-plan` comments.
5. **Create issues** — When validation is approved and `createIssuesAfterPlan` is true, `createIssuesFromPlanActivity` runs: creates GitHub issues from plan todos (gated by `createGitHubIssuesFromPlan`), with idempotency by parent link + title.
6. **Execution** — Existing todo-loop / agent-coordination workflows can run against the created issues/tasks (or MCP todos). No new workflow; execution is unchanged.

**How to verify E2E:**

- **Webhook:** Send an `issue_comment` event with body `@numrh-saas /proceed-to-plan` to the webhook endpoint; ensure Temporal worker is running and check that the planning workflow runs and (when validation is approved) create-issues runs. Optionally use a real repo/issue and confirm plan comment and sub-issues appear.
- **CLI E2E case:** Run discovery/plan-proceed with `--repo` and `--issue`: `npm run cli workflow discovery --repo <owner/repo> --issue <number>` (optional `--workspace <path>`). The planning workflow starts with the same input contract as webhook (`createIssuesAfterPlan: config.enableCreateIssuesFromPlan`). When validation and create-issues are enabled, the same flow as webhook applies: plan → validate → create issues (when approved). Run `npm run cli workflow discovery --repo owner/repo --issue N --workspace /path/to/project` with a workspace that has a project; ensure Temporal worker is running; check workflow list for the started planning workflow and (after it completes and validation is approved) that sub-issues exist.
- **Feature flags for full path:** `ENABLE_DISCUSSION_QA` (default true), `ENABLE_CREATE_ISSUES_FROM_PLAN` (default true), and (for GitHub issues) project has `githubProjectNumber` or `CREATE_GITHUB_ISSUES_FROM_PLAN=true`. Plan validation is always run; use `/approve-plan` or timeout/skip config to get approval.
- **Automated (unit):** `src/temporal/workflows/__tests__/planning.workflow.test.ts` asserts the planning workflow input supports `createIssuesAfterPlan` and that CLI discovery uses the same workflow input shape as webhook for the full path (plan → validate → create issues when approved). It also asserts the workflow implementation chains `validatePlanActivity` → `savePlanValidationPendingActivity` → `createIssuesFromPlanActivity` when `createIssuesAfterPlan` is true (full-flow regression).

---

## Integration: Comment → Q&A → /proceed-to-plan → plan → validate → create issues; validation rejected path

**Implemented end-to-end:**

1. **Comment → Q&A** — `issue_comment` webhook: if the comment is not a mention-command and `ENABLE_DISCUSSION_QA` is not `false`, the event is handled by `handleIssueComment` (Q&A agent); the agent replies in the issue. See `webhook.routes.ts` / `workspace-webhook.routes.ts` and `issue-comment.handler.ts`.
2. **/proceed-to-plan → plan** — When the comment is a mention-command (e.g. `@numrh-saas /proceed-to-plan`), it is dispatched to `handleMentionCommandFromIssueComment` → `handlePlanCommand`, which starts `planningWorkflow` with `createIssuesAfterPlan: config.enableCreateIssuesFromPlan` so the workflow will run create-issues when validation is approved.
3. **Plan → validate** — Inside `planningWorkflow`: after the planner runs, `validatePlanActivity` runs; its result (approved/rejected + reason) is stored via `savePlanValidationPendingActivity`. Human validation can later update the same row via `/approve-plan` or `/reject-plan`.
4. **Validate → create issues** — After saving validation, the workflow calls `createIssuesFromPlanActivity` only when `input.createIssuesAfterPlan` is true (set from webhook/CLI using `config.enableCreateIssuesFromPlan`). The activity gates on `planValidationService.getOrSetWithTimeout`: only when the stored result is `approved` does it create GitHub issues from plan todos; otherwise it returns `created: 0` and `reason: <result>` (e.g. `rejected`).
5. **Validation rejected path** — When validation is **rejected** (by automated validation or by human `/reject-plan`), the stored result is `rejected`. When `createIssuesFromPlanActivity` runs, it reads that result and returns immediately with `created: 0`, `reason: 'rejected'`; **no GitHub issues are created**. The plan and internal/MCP todos still exist; only the "create issues from plan" step is skipped.

---

## Validation storage

**Implemented:** DB table `plan_validations` (migration `015_plan_validations.sql`). Stores `validation_result` (pending | approved | rejected | skipped), `validation_result_at`, and `reason` per (project_id, task_id). The workflow saves a row after planning via `savePlanValidationPendingActivity`; human updates via `/approve-plan` / `/reject-plan` call `planValidationService.updateResult`. Create-issues is gated: `createIssuesFromPlanActivity` calls `planValidationService.getOrSetWithTimeout` and only runs when result is `approved` (timeout/skip config applies when no human result yet). See [PLAN_VALIDATION.md](PLAN_VALIDATION.md). Alternative (structured issue comment with marker) was not implemented; DB table chosen.

### Integration: Human validation path

The human validation path is integrated so that **comment or timeout updates the stored result**, and the **workflow gates create-issues** on that result.

1. **Comment path** — When a user comments `@numrh-saas /approve-plan` or `@numrh-saas /reject-plan` on the issue, the mention-command handler (`mention-command.handler.ts`) resolves the project and task for the issue, calls `planValidationService.updateResult(workspacePath, projectId, taskId, result, reason)`, and posts a confirmation comment. The stored row in `plan_validations` is updated (e.g. from `pending` to `approved` or `rejected`). A later run of create-issues-from-plan (e.g. via CLI or a re-run) will then see the updated result via `getOrSetWithTimeout` and create issues only when `approved`.

2. **Timeout path** — When no human comment has set a result and the configured timeout has elapsed, `getOrSetWithTimeout` (in `plan-validation.repository.ts`) computes the result from `PLAN_VALIDATION_SKIP_IF_TIMEOUT` (approve | reject | skip-create), **writes it to the same table** via `updateResult`, and returns the decision with `fromTimeout: true`. So the stored result is updated by the timeout path as well. Create-issues activity then gates on that result (e.g. does not create issues when result is `skipped` or `rejected`).

3. **Workflow gates create-issues** — The create-issues-from-plan activity does not run create-issues until the stored result is `approved`. It calls `planValidationService.getOrSetWithTimeout`; if the result is `null` (still pending), `rejected`, or `skipped`, it returns early with `created: 0` and the appropriate `reason`. Only when the result is `approved` (from human `/approve-plan`, from timeout with skip=approve, or from automated validation) does it proceed to create GitHub issues from plan todos.

---

## Idempotency (duplicate issues)

**Command-run key for `/proceed-to-plan`:** `/proceed-to-plan` reuses the same command-run key as `/plan` (via `getCommandKeyCommand` in `command-run.service`). So running `/plan` then `/proceed-to-plan` (or the reverse) on the same issue returns "Already processed" and does not start a duplicate planning workflow unless the user adds `force` or uses `/rerun`.

**Duplicate issues from plan (idempotency):** Before creating GitHub issues from plan todos, the create-issues-from-plan activity lists existing open issues that contain "Parent: #parentIssueNumber" in the body (via `githubService.listIssuesWithParentLink`, which uses the GitHub Search API). For each plan todo, if an issue already exists with the same title (case-insensitive, trimmed) and that parent link, the activity skips creation and reuses the existing issue number. Thus re-running create-issues does not create duplicate issues. Matching is by **parent link + title** (label-based matching was not implemented). The activity returns `created` = number of newly created issues and `issueNumbers` = all sub-issue numbers (existing + new). Unit test: `create-issues-from-plan.activities.test.ts` ("skips creating issue when one exists with same title and parent link (idempotency)").

---

## Design decisions — unchanged

The following remain as previously decided; no design change.

| Area | Decision (unchanged) |
|------|----------------------|
| **Discussion vs planning** | Use a clear trigger (e.g. `/proceed-to-plan`) and optional label/state to separate discussion from planning. No change to this split. |
| **Validation blocking** | Timeout or “skip validation” and store result + timestamp (see `PLAN_VALIDATION_TIMEOUT_MS`, `PLAN_VALIDATION_SKIP_IF_TIMEOUT`, `plan_validations` table). Implemented; approach unchanged. |
| **Duplicates** | Idempotency for issue creation (e.g. by title/label or parent link). Implemented by parent link + title (see Idempotency section above). |
| **Scope creep** | Build in order: discussion + trigger → validation → create issues → orchestration. No change. |
| **Q&A cost** | Discussion-phase Q&A cost accepted as-is or mitigated via config (e.g. optional agent, limits). No change. |
| **Backlog API** | Use existing backlog service; create sub-issues with non-existing `issueNumber` (e.g. 0) + title/body. No change. |
| **Feature flags, /proceed-to-plan, optional workflow steps, data** | Feature flags remain (ENABLE_DISCUSSION_QA, ENABLE_PLAN_VALIDATION, ENABLE_CREATE_ISSUES_FROM_PLAN); `/plan` unchanged; `/proceed-to-plan` kept as trigger (not removed). Validation and create-issues-from-plan remain optional (gated by flags/config). Data approach (e.g. `plan_validations` table, command-run idempotency) unchanged. |

---

## Future enhancements

| Enhancement | Description | Where to implement |
|-------------|-------------|--------------------|
| **Reminder before timeout** | Post a comment on the issue shortly before `PLAN_VALIDATION_TIMEOUT_MS` elapses (e.g. 1 hour before) to nudge reviewers to approve or reject. | Requires a scheduled job or workflow that reads `plan_validations` for `pending` rows where `plan_completed_at + (timeout - reminder offset)` is near now; then post comment with link to issue and instructions for `/approve-plan` or `/reject-plan`. See `plan-validation.repository.ts` and `getOrSetWithTimeout`. |
| **Parent workflow** | Single entry-point workflow that chains discussion → plan → validate → create → execution in one orchestrated run. | New workflow or CLI command that runs discussion agent, then starts planning workflow with `createIssuesAfterPlan`, then waits for validation and create-issues. Optional; current design uses two entry points (webhook + CLI) each invoking the planning workflow. |

---

## Related docs

- **[HOW_TO_USE_DISCOVERY_TO_EXECUTION.md](HOW_TO_USE_DISCOVERY_TO_EXECUTION.md)** — **How to use** discovery-to-execution (step-by-step for webhook and CLI)
- [PLAN_VALIDATION.md](PLAN_VALIDATION.md) — plan validation activity, timeout/skip, storage
- [WEBHOOK_COMMANDS.md](WEBHOOK_COMMANDS.md) — `/plan`, `/proceed-to-plan`, other commands
- [scripts/verify-discovery-e2e.md](../scripts/verify-discovery-e2e.md) — E2E verification steps for the discovery-to-execution flow
