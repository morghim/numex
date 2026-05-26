# Agent Coordination & Planning Extension Plan

**Related:** Issue #111  
**Mode:** Long task (draft PR after first commit)  
**Commit style:** Conventional commits, small and reviewable

---

## Context (from codebase analysis)

### Agent coordination workflow (`agent-coordination.workflow.ts`)

- **Steps:** Load task → classify short/long → match agent → policy decision → assign → subagents check → context pack + skills + learned context + todos → workspace get/create → start comment → agent execution (or subagent orchestration) → todo completion → state update → learning → **build+test** → final commit → **PR creation** → completion comment → todo loop.
- **Step 13 (pre-extension):** Only `runBuildChecksActivity` with `mode: 'tests-full'` (build + test). Lint was not run in this workflow.
- **PR:** Draft PR created for long tasks when issue number exists; body includes test result (build/tests). No lint in PR body before this extension.
- **Completion comment:** Agent name, task, mode, PR link, notes. No checks summary before this extension.

### Planning workflow (`planning.workflow.ts`)

- Creates plan, validates, cover-gaps loop, creates todos, optionally `createIssuesFromPlan`. No test/lint/build or PR review in this workflow (execution is handled by agent-coordination when tasks are run).

### Automation (`src/webhook/automation/`)

- **Registry:** `GitHubEventAutomationRegistry` maps GitHub event types (e.g. `workflow_run`, `check_suite`) to handlers.
- **Config:** Per-workspace `automations.actionFailureToIssue` in project config.
- **Handlers:** e.g. action-failure → create issue. No internal events yet for “agent task done” or “PR created”.

### PR review flow (`pr-review.workflow.ts`)

- Checkout PR → run agent review → verify/submit review → cleanup → post comment. Invoked by webhook/CLI (`/review`). Not auto-triggered after agent creates a draft PR.

---

## Plan (extensions)

### 1. Full test/lint/build in agent coordination ✅ (first commit)

- **Step 13:** Run **lint** in addition to build+test.
  - After `runBuildChecksActivity`, call `runLintActivity` (agent workspace, timeout e.g. 5 min).
  - Combine into a single `postAgentTestResult`: `{ ran, buildPassed, testsPassed, lintPassed }`.
- **PR body:** Extend `TestResult` and rich PR body to include **Lint** line (e.g. `Lint: ✅ passed` / `❌ failed`).
- **Completion comment:** Add optional **Checks** line (build ✅ / ❌, lint ✅ / ❌, tests ✅ / ❌) when checks were run.
- **KPI:** `firstPassSuccess` now also requires `lintPassed !== false` when present.

**Files touched:**

- `src/temporal/workflows/agent-coordination/activity-proxies.ts` — export `runLintActivity`.
- `src/temporal/workflows/agent-coordination.workflow.ts` — Step 13 lint + type + completion comment + firstPassSuccess.
- `src/temporal/workflows/agent-coordination/comment-builders.ts` — `buildCompletionComment` accepts optional `checks`.
- `src/utils/pr-commit-builder.ts` — `TestResult.lintPassed`, `buildRichPRBody` lint line.
- `src/temporal/activities/github-activities-pr-create.ts` — `testResult` type includes `lintPassed`.

### 2. Automation events (follow-up)

- Emit or trigger automation when:
  - Agent workflow completes (success/failure).
  - Draft PR is created.
  - Build/lint/test results are available (could be part of “task done” payload).
- Options:
  - New activity `emitAutomationEventActivity(eventType, payload)` that calls an internal bus or webhook.
  - Or register “internal” event handlers that downstream workflows can subscribe to (e.g. “on_pr_created” → optional auto-review).
- Keep per-workspace gating (e.g. only emit if automation config allows).

### 3. PR-ready + review (follow-up)

- **PR-ready:** After creating draft PR, optionally:
  - Mark PR as “ready for review” (convert draft to ready via GitHub API), and/or
  - Add a config flag to auto-start **PR review workflow** (e.g. start `prReviewWorkflow` as child or signal).
- **Review:** Reuse existing `prReviewWorkflow`; trigger can be:
  - Manual: `/review` (current).
  - Optional auto: when draft PR is created and workspace/config allows.

---

## Implementation order

| # | Item | Status |
|---|------|--------|
| 1 | Full test/lint/build in agent-coordination (Step 13 + PR body + completion comment + KPI) | ✅ First commit |
| 2 | Document plan (this file) and link to issue #111 | ✅ Done |
| 3 | Create draft PR after first commit (long-task mode) | Pending |
| 4 | Automation events (emit on task_done / pr_created) | Pending |
| 5 | PR-ready: mark draft ready + optional auto-trigger PR review | Pending |

---

## Testing

- Unit tests: agent-coordination workflow test file uses local types; extend coverage for `postAgentTestResult` including `lintPassed` if needed.
- Integration: Run agent coordination on a task and confirm Step 13 runs build, lint, and test and that completion comment and PR body show all three.

---

## References

- `docs/AGENT_COORDINATION_WORKFLOW.md` — workflow steps and activities.
- `docs/WEBHOOK_AUTOMATION.md` — event-driven automation (Issue #88).
- `src/temporal/workflows/pr-review.workflow.ts` — PR review orchestration.
- `.cursur/skills/git-workflow/references/pull-request-workflow.md` — PR best practices.
