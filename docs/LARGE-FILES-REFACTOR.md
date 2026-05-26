# Large Files to Split and Refactor for Readability

This document lists the largest files in the codebase and recommends how to split or refactor them for better readability and maintainability.

---

## 1. `src/temporal/workflows/agent-coordination.workflow.ts` (~1,467 lines)

**Why it’s heavy:** One workflow file with activity proxies, timeouts, comment builders, plan/error helpers, and the main orchestration.

**Recommended split:**

| Extract to | Content | Benefit |
|------------|--------|--------|
| `workflows/agent-coordination/activity-proxies.ts` | All `proxyActivities<...>(...)` calls and timeout constants | Shrinks main file; single place for activity wiring. |
| `workflows/agent-coordination/comment-builders.ts` | `truncateText`, `extractErrorType`, `buildStartComment`, `buildCompletionComment`, `buildErrorComment`, `buildWorkflowGuidanceLines`, `buildWorkspaceInstructions`, `formatTodosForPrompt` | Pure string helpers; easy to test and reuse. |
| `workflows/agent-coordination/plan-helpers.ts` | `determineIsShortTask`, `buildPlanLines`, `formatPlan` | Small, deterministic helpers. |
| Keep in main file | `AgentCoordinationInput` / `AgentCoordinationOutput`, `agentCoordinationWorkflow` | Orchestration only; file stays ~400–600 lines. |

**Constraint:** Workflow code runs in Temporal’s deterministic sandbox. Extracted modules must be workflow-safe (no Node I/O, use only workflow SDK and proxied activities). Keep imports and bundle boundaries in mind.

---

## 2. `src/services/learning-loop.service.ts` (~1,165 lines)

**Why it’s heavy:** One class handling pattern detection, auto-skill generation, effectiveness tracking, auto-rule generation, queries, knowledge capture, and row mappers.

**Recommended split:**

| Extract to | Content | Benefit |
|------------|--------|--------|
| `learning-loop.types.ts` | `TaskPattern`, `AutoSkill`, `AutoRule`, `PatternStats`, `RecordTaskInput`, `ReviewFeedbackInput`, etc. | Shared types; clearer API surface. |
| `learning-loop.mappers.ts` or inline in repo | `mapAutoSkillRow`, `mapAutoRuleRow`, `mapPatternRow` | Isolates DB row → entity mapping. |
| `learning-loop-auto-skill.ts` | `generateAutoSkill`, `formatAutoSkillMarkdown` (and any private helpers only used by auto-skill) | Shrinks main class; single responsibility. |
| `learning-loop-auto-rule.ts` | `normalizeErrorPatternForRule`, `deriveRuleConfidence`, `deriveRulePriority`, `deriveConflictDomain`, `generateRuleContent`; and the `record*FailurePattern` / rule-creation paths | Same as above for rules. |
| Keep in main class | DB access, `recordCompletedTask`, `recordSkillApplication`, `recordSkillOutcome`, `recordReviewFeedback`, `getActiveAutoSkills`, `getActiveAutoRules`, `getPatternStats`, `captureTaskKnowledge` (orchestration only) | Main service stays as coordinator; implementation details live in extracted modules. |

Use dependency injection or static helpers so the main class calls into the new modules without holding huge private methods.

---

## 3. `src/temporal/activities/github.activities.ts` (~1,136 lines)

**Why it’s heavy:** Many activity functions in one file, already grouped by section comments.

**Recommended split (by domain):**

| New file | Activities to move | Approx. lines |
|----------|--------------------|----------------|
| `github-activities-project.ts` | `fetchProjectItems`, `updateProjectItemField` | ~40 |
| `github-activities-comments.ts` | `createIssueComment`, `createIssueCommentActivity`, `getIssueDetails`, `getIssueDetailsForPromptActivity` | ~120 |
| `github-activities-sync.ts` | `syncFromGitHubActivity`, `getSyncStateActivity` | ~30 |
| `github-activities-pr-create.ts` | `createDraftPullRequestActivity`, `getExistingPRForIssueActivity` | ~100 |
| `github-activities-repo.ts` | `getProjectRepoActivity`, `getProjectByWorkspaceActivity` | ~60 |
| `github-activities-pr-checkout.ts` | `createPRCheckoutWorktreeActivity`, `getPRDiffLineMapActivity`, `getPRFilesSummaryActivity`, `getPRDetailsActivity`, `getPRDiffWithContextActivity` | ~430 |
| `github-activities-pr-lock.ts` | `acquirePRFixLockActivity`, `releasePRFixLockActivity` | ~80 |
| `github-activities-branch.ts` | `preparePRBranchInPlaceActivity` | ~150 |
| `github-activities-commit.ts` | `commitAndPushFixChangesActivity`, `commitAndPushTodoChangesActivity` | ~200 |

**Public API:** Keep `github.activities.ts` as a barrel that re-exports all activities so workflows and tests keep importing from one place.

---

## 4. `src/temporal/workflows/todo-loop.workflow.ts` (~1,054 lines)

**Recommendation:** Apply the same pattern as agent-coordination:

- Extract **activity proxies** to e.g. `todo-loop/activity-proxies.ts`.
- Extract **comment/string helpers** to e.g. `todo-loop/comment-builders.ts` or `todo-loop/helpers.ts`.
- Leave the main file with input/output types and the workflow function.

---

## 5. `src/cli/commands/agent.commands.ts` (~997 lines)

**Why it’s heavy:** Many subcommands (list, show, todos, enable, disable, check-mcp, ask, create, complex-workflow, add-default) in one `registerAgentCommands`.

**Recommended split:**

| Extract to | Commands | Benefit |
|------------|----------|--------|
| `agent.commands.list.ts` | `agent list`, `agent show`, `agent todos` | Read/list surface in one place. |
| `agent.commands.lifecycle.ts` | `agent enable`, `agent disable` | Small, focused. |
| `agent.commands.mcp.ts` | `agent check-mcp` | MCP-specific. |
| `agent.commands.ask.ts` | `agent ask` | Single large action. |
| `agent.commands.create.ts` | `agent create` | Create flow (often large). |
| `agent.commands.workflow.ts` | `agent complex-workflow` | Workflow-specific. |
| `agent.commands.defaults.ts` | `agent add-default` | Defaults setup. |

**Public API:** Keep `agent.commands.ts` as the single entry that calls `registerAgentListCommands(program)`, `registerAgentCreateCommands(program)`, etc., so CLI registration stays in one place.

---

## 6. `src/services/github.ts` (~917 lines)

**Why it’s heavy:** One class with comments, issues, PRs, reviews, git config, and a large `createDraftPullRequest` plus `generatePRBody`.

**Recommended split:**

| Extract to | Content | Benefit |
|------------|--------|--------|
| `github/comments.ts` or `github/comment-methods.ts` | `postComment`, `postPRComment`, `postErrorComment`, `listIssuesWithParentLink`, `createIssue`, `addIssueLabel` | Comment/issue API in one place. |
| `github/review-methods.ts` | `submitPRReview`, `submitRequestChangesReview` | Review logic isolated. |
| `github/pr-lookup.ts` | `getExistingPR`, `getPullRequestDetails`, `getExistingPRDetailsByIssue` | PR lookup only. |
| `github/git-helpers.ts` | `ensureOriginRemote`, `checkoutRemoteBranch`, `hasGitUserEmail`, `hasGitUserName`, `getGitUserEmail`, `getGitUserName`, `ensureGitUserConfig`, `hasUncommittedChanges`, `getChangedFiles` | Git/workspace helpers; reusable. |
| `github/pr-body.ts` | `generatePRBody`, `shouldCreatePR` | PR body and heuristic; easy to test. |
| Keep in main class | `createDraftPullRequest`, `updatePullRequestFromWorkspace`, and any high-level orchestration that composes the above | Main class stays as facade; big blocks move out. |

Main class can require or import the new modules and delegate, or you can keep the class and move implementations into a separate “github-internals” module used only by `GitHubService`.

---

## 7. `src/temporal/activities/build.activities.ts` (~906 lines)

**Recommendation:** If it’s one big “build + fix” flow, split by phase (e.g. detect failure → suggest fix → apply). If it’s many small activities, group by domain (e.g. build vs lint vs test) into `build-activities-*.ts` and re-export from a single barrel.

---

## 8. `src/services/cursor-agent.service.ts` (~903 lines)

**Recommendation:** Inspect method groups (e.g. session, prompt building, tool handling, streaming). Extract:

- **Types** to `cursor-agent.types.ts`.
- **Prompt/builders** to `cursor-agent-prompts.ts` (or similar).
- **Tool adapters** to a dedicated module if they’re a large block.

Keep the main class as the orchestrator that uses these modules.

---

## 9. `src/temporal/workflows/planning.workflow.ts` (~860 lines)

**Recommendation:** Same as agent-coordination and todo-loop: extract activity proxies and pure helpers (comment/string formatting) into sibling modules; keep the workflow file as orchestration + types.

---

## 10. `src/cli/commands/backlog.commands.ts` (~839 lines)

**Recommendation:** Group subcommands (e.g. list, process, trigger) into separate files and have `backlog.commands.ts` only register them. Same pattern as agent.commands.

---

## Summary table

| File | Lines | Priority | Main action |
|------|-------|----------|-------------|
| `agent-coordination.workflow.ts` | 1,467 | High | Extract proxies + comment/plan helpers. |
| `learning-loop.service.ts` | 1,165 | High | Extract types, mappers, auto-skill, auto-rule. |
| `github.activities.ts` | 1,136 | High | Split by domain; keep barrel. |
| `todo-loop.workflow.ts` | 1,054 | Medium | Same as agent-coordination. |
| `agent.commands.ts` | 997 | High | Split by command group. |
| `github.ts` | 917 | High | Extract comments, PR lookup, git helpers, PR body. |
| `build.activities.ts` | 906 | Medium | Split by phase or domain. |
| `cursor-agent.service.ts` | 903 | Medium | Extract types, prompts, tools. |
| `planning.workflow.ts` | 860 | Medium | Extract proxies + helpers. |
| `backlog.commands.ts` | 839 | Medium | Split by command group. |

---

## Order of work

1. **github.activities.ts** – Clear section comments; split by section and add barrel. Low risk.
2. **learning-loop.service.ts** – Extract types and mappers first; then auto-skill and auto-rule.
3. **agent.commands.ts** – Extract 2–3 command groups first (e.g. list, create) and keep registration in main file.
4. **github.ts** – Extract git helpers and PR body; then comment/review modules.
5. **agent-coordination.workflow.ts** – Extract comment builders and plan helpers; then activity proxies, respecting Temporal workflow constraints.

Doing one file (or one extracted module) at a time and re-running tests after each step will keep the refactor safe and reviewable.
