# Event-driven automation (Issue #88)

Event-driven automation layer for GitHub webhooks: factory-style registry, per-workspace enable/disable, and handlers for issues, PRs, CI failures, discussions, and scheduled runs.

## Factory / registry

- **Registry:** `GitHubEventAutomationRegistry` in `src/webhook/automation/registry.ts` maps event types to route handlers.
- **Routes:** `webhook.routes.ts` and `workspace-webhook.routes.ts` dispatch by event type via the registry (no long if/else).
- **Handlers:** Registered for `workflow_run`, `check_suite`, `push`, `issues`, `issue_comment`, `pull_request`, `pull_request_review`, `discussion`, and `discussion_comment`; new event types can be added by registering handlers without changing the router.

## Per-workspace config

- **Source (file-first):** The app reads **`.opencode/project.json`** in the workspace root when present. That file can contain both `automations` and `verify`. If the file is missing or invalid, config falls back to the project’s `project.config` in the database.
- **Automations:** Key `automations.actionFailureToIssue` (boolean), plus other automation flags (see table below). Missing or malformed config → defaults (all automations off). Only `actionFailureToIssue === true` enables that automation; string `"true"`, number `1`, or any other value leaves it disabled.
- **Verify:** Optional `verify` object (see [Per-workspace verify](#per-workspace-verify-build-gate)) controls how the agent-coordination workflow runs the “verify” step (script, agent, or static build+lint).
- **Resolution:** Workspace webhook uses `workspaceContext.workspacePath`; global webhook uses `getProjectByGithubRepo(repo)` then that project’s workspace path.

### Enabling action-failure automation

Store the following in your project’s config (e.g. in the database as `project.config` or equivalent). Only `actionFailureToIssue: true` turns the automation on:

```json
{
  "automations": {
    "actionFailureToIssue": true
  }
}
```

If `automations` is missing or `actionFailureToIssue` is not exactly `true`, the automation stays disabled for that workspace.

### Issue and planning automations (Phase 1)

| Key | Type | Description |
|-----|------|-------------|
| `autoPlanOnIssueOpen` | boolean | When an issue is **opened**, start the planning workflow for that issue (same as `/plan`). Requires a project for the workspace; cooldown per repo+issue applies. |
| `autoPlanOnLabel` | string[] | When an issue is **labeled** with one of these labels (case-insensitive), start the planning workflow. Example: `["plan:ready", "ready-to-plan"]`. If set, only these labels trigger auto-planning; other labels may still trigger the agent workflow per existing logic. |

Configure via `.opencode/project.json` or project config in the database. No dedicated CLI toggles for these; use the JSON config.

### PR review and DevSecOps automations

Additional keys under `automations` (all default off):

| Key | Type | Description |
|-----|------|-------------|
| `autoReviewOnPR` | boolean | Start PR review workflow when a PR is opened. |
| `autoReviewOnReadyForReview` | boolean | Start PR review when a draft PR is marked **ready for review** (`ready_for_review`). Also runs on `reopened` when `autoReviewOnPR` or `autoReReviewOnPush` is true. |
| `autoReReviewOnPush` | boolean | Re-run PR review when new commits are pushed (synchronize). |
| `reviewCooldownMs` | number | Min ms between starting a review for the same PR (default 300000). |
| `autoFixOnReviewChanges` | boolean | When a **human** submits "changes requested", start the PR fix workflow. |
| `autoMergeOnApproval` | boolean | When a review is submitted with state **approved**, merge the PR (via `gh pr merge`). Posts a comment on success or if merge is skipped (e.g. checks failing). |
| `preReviewTools` | object | `{ eslint?: boolean, semgrep?: boolean }` — run before agent review. |
| `securityScanOnPR` | boolean | Run security scan workflow (SAST + SCA + secrets) on PR open/sync. |
| `dependencyAuditOnPR` | boolean | Run dependency audit workflow on PR open/sync. |
| `secretsScanOnPush` | boolean | Run secrets scan on push (scans workspace; workflow `secretsScanOnPushWorkflow`). |
| `containerScanOnBuild` | boolean | Run container scan when a build-like `workflow_run` completes successfully (image ref derived from repo + SHA). |
| `autoRemediateSecurity` | string | `'issue'` \| `'pr_comment'` \| `'block'` — how to remediate security findings. |

### CI failure auto-fix (Phase 2)

| Key | Type | Description |
|-----|------|-------------|
| `autoFixOnCIFailure` | boolean | When a **workflow_run** or **check_suite** completes with `conclusion === 'failure'` and the run looks like a code problem (same heuristic as action-failure-to-issue), and the branch is the head of an open PR, start the **build-and-fix** workflow for that PR. Deterministic workflow ID per repo+PR to avoid duplicate runs. |

Workspace is resolved from the repo (global webhook) or from the workspace path (workspace webhook). If no open PR exists for the head branch, the handler does nothing.

### Discussion and scheduled (Phase 3)

| Key | Type | Description |
|-----|------|-------------|
| `autoDiscoverFromDiscussion` | boolean | When a **discussion** or **discussion_comment** is created and the body contains an issue reference (e.g. `#123`), start the planning workflow for that issue (if workspace is resolved and config enabled). |

**Scheduled automation** (stub): `runScheduledAutomation({ workspacePath?, kind? })` can be invoked by cron, Temporal schedule, or API. It currently logs and returns a placeholder message; future use: nightly planning refresh, stale PR re-review, etc. No config key required; pass `workspacePath` when invoking.

Example config enabling auto-plan on issue open, auto PR review, auto-merge on approval, CI failure auto-fix, and security scan (and optional per-workspace verify):

```json
{
  "automations": {
    "actionFailureToIssue": true,
    "autoPlanOnIssueOpen": true,
    "autoPlanOnLabel": ["plan:ready"],
    "autoReviewOnPR": true,
    "autoReviewOnReadyForReview": true,
    "autoReReviewOnPush": true,
    "reviewCooldownMs": 300000,
    "autoFixOnReviewChanges": true,
    "autoMergeOnApproval": true,
    "autoFixOnCIFailure": true,
    "autoDiscoverFromDiscussion": false,
    "preReviewTools": { "eslint": true, "semgrep": true },
    "securityScanOnPR": true,
    "dependencyAuditOnPR": true,
    "autoRemediateSecurity": "pr_comment"
  },
  "verify": {
    "script": "./scripts/verify.sh",
    "agentPrompt": null
  }
}
```

When using the file `.opencode/project.json`, the same shape applies; see [VERIFY_CONFIG.md](VERIFY_CONFIG.md) for verify options and the `workspace verify-init` CLI.

See `docs/DEVSECOPS_TOOLCHAIN.md` for the security toolchain and worker image requirements.

### Per-workspace verify (build gate)

When the agent-coordination workflow runs the verify step (e.g. after the agent makes changes), it chooses how to verify in this order:

1. **Verify script:** If `verify.script` is set in config (in `.opencode/project.json` or DB `project.config`), the workflow runs that script or command in the workspace (e.g. `./scripts/verify.sh` or `pnpm run ci`). On failure, the agent is asked to fix and the script is re-run up to a max number of attempts.
2. **Agent verify:** Else if `verifyViaAgent` is true or `verify.agentPrompt` is set, the workflow runs an agent with a custom prompt (`verify.agentPrompt` if set, otherwise the default verify prompt).
3. **Static build + lint:** Otherwise it runs the built-in build checks and lint (same as before).

Config shape (under `.opencode/project.json` or `project.config`):

| Key | Type | Description |
|-----|------|-------------|
| `verify.script` | string | Path relative to workspace (e.g. `./scripts/verify.sh`) or a command (e.g. `pnpm run ci`). When set, this is used as the verify step instead of static build/lint (and optionally instead of agent). |
| `verify.agentPrompt` | string \| null | When no script is set and agent-based verify is used, this prompt is passed to the agent; if null/absent, the default verify prompt is used. |

To initialize or update verify config in the workspace file, use the CLI: **`workspace verify-init`** (see [QUICK_REFERENCE.md](QUICK_REFERENCE.md) and [VERIFY_CONFIG.md](VERIFY_CONFIG.md)).

### When each automation runs (summary)

| Event | Config key | Action |
|-------|------------|--------|
| `issues.opened` | `autoPlanOnIssueOpen` | Start planning workflow for the issue. |
| `issues.labeled` | `autoPlanOnLabel` (label in list) | Start planning workflow for the issue. |
| `pull_request` opened/synchronize | `autoReviewOnPR` / `autoReReviewOnPush` | Start PR review workflow. |
| `pull_request` ready_for_review / reopened | `autoReviewOnReadyForReview` / `autoReviewOnPR` | Start PR review workflow. |
| `pull_request_review` submitted (approved) | `autoMergeOnApproval` | Merge the PR; post comment. |
| `pull_request_review` submitted (changes_requested) | `autoFixOnReviewChanges` | Start PR fix workflow (human reviewer only). |
| `workflow_run` / `check_suite` completed failure | `autoFixOnCIFailure` | If branch is PR head, start build-and-fix workflow. |
| `discussion` / `discussion_comment` created | `autoDiscoverFromDiscussion` | If body contains `#<number>`, start planning for that issue. |

### Global webhook and workspace resolution

- **Workspace webhook** (`/api/:workspace_name/github/event`): The URL path identifies the workspace, so all automations (issue, PR, CI failure, discussion) run when the corresponding config flags are enabled.
- **Global webhook** (`/api/github/event`): The app resolves the workspace from the repository via `getProjectByGithubRepo(repo)`. If a project exists with that `githubRepo`, the same automations run as for the workspace webhook. If no project matches, only the core handlers (e.g. `handlePullRequest`, `handlePRReview`) run without automation workflows.

### Push and workflow_run (success) handlers

- **Push:** When `push` is received and `secretsScanOnPush` is enabled for the workspace (resolved from repo for global webhook), the app starts `secretsScanOnPushWorkflow`, which runs `runSecretsScanActivity(workspacePath)` on the workspace.
- **workflow_run (success):** When a `workflow_run` completes with `conclusion === 'success'` and the workflow name/path suggests a build (e.g. contains `build`, `docker`, `image`), and `containerScanOnBuild` is enabled, the app derives an image ref (e.g. `ghcr.io/owner/repo:sha`) and starts `containerScanWorkflow`.

### Enabling or disabling via CLI

You can turn the automation **on** or **off** per workspace from the CLI:

```bash
# Show current automation settings for the workspace
npm run cli -- project automation show [--workspace <path>]

# Action failure -> create issue when Actions run fails (code-problem heuristic)
npm run cli -- project automation action-failure-to-issue on [--workspace <path>]
npm run cli -- project automation action-failure-to-issue off [--workspace <path>]

# Auto PR review when PR is opened/synced
npm run cli -- project automation auto-review-on-pr on [--workspace <path>]
npm run cli -- project automation auto-review-on-pr off [--workspace <path>]

# Security scan (SAST + SCA + secrets) on PR open/sync
npm run cli -- project automation security-scan on [--workspace <path>]
npm run cli -- project automation security-scan off [--workspace <path>]

# Dependency audit on PR open/sync
npm run cli -- project automation dependency-audit on [--workspace <path>]
npm run cli -- project automation dependency-audit off [--workspace <path>]
```

If you omit `--workspace`, the CLI will prompt you to select a workspace (or use the default). The setting is stored in the project’s config in the database and is applied the next time the relevant webhook is received for that workspace.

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

To avoid creating multiple issues for the same failed run/suite, the handler supports **optional dedup by run/check_suite id** (follow-up): we remember recent `(repo, run_id)` / `(repo, suite_id)` and skip creation if we already created an issue for that id.

- **Keys:** `workflow_run:repo:id` and `check_suite:repo:id` (e.g. `workflow_run:owner/repo:12345`).
- **When we skip:** Before creating an issue we check whether that key is already in the cache; if so, we skip and log.
- **When we add:** Only after a successful `createIssue` do we add the key to the cache.
- **Cache:** In-memory, bounded (max 500 entries); when full, the cache is cleared. Follow-up work could add persistence or TTL/size tuning.

Implemented in `src/webhook/automation/handlers/action-failure-to-issue.handler.ts` (`dedupKey`, `shouldSkipDedup`, `markCreated`, `recentCreatedKeys`, `MAX_DEDUP_ENTRIES`).

## Implementation reference

- **Issue auto-planning:** `src/webhook/automation/issue-automation.ts` (`maybeStartAutoPlanning`, `isAutoPlanLabel`). Cooldown: 1 min per repo+issue; max 500 entries in-memory.
- **PR automation (review, fix, merge):** `src/webhook/automation/pr-automation.ts` (`maybeStartAutoPRReview`, `maybeStartAutoFixOnReviewChanges`, `maybeStartAutoMergeOnApproval`). Merge uses `container.github.mergePullRequest` (delegates to `pr-lookup.mergePullRequest`).
- **CI failure auto-fix:** `src/webhook/automation/handlers/ci-failure-auto-fix.handler.ts` (`handleWorkflowRunCIFailureAutoFix`, `handleCheckSuiteCIFailureAutoFix`). Same code-problem heuristic as action-failure; PR lookup by head branch via `getPRNumberByHeadBranch`.
- **Discussion auto-discover:** `src/webhook/automation/handlers/discussion-automation.handler.ts` (`handleDiscussionAutoDiscover`). Extracts first `#<number>` from discussion/comment body.
- **Scheduled (stub):** `src/webhook/automation/scheduled-automation.ts` (`runScheduledAutomation`). Returns `{ ran, message }`; extend for nightly/hourly runs.
- **Config parsing:** `src/webhook/automation/workspace-config.ts` (`parseAutomationConfigFromObject`, `getWorkspaceAutomationConfig`). New keys: `autoPlanOnIssueOpen`, `autoPlanOnLabel`, `autoReviewOnReadyForReview`, `autoFixOnCIFailure`, `autoDiscoverFromDiscussion`.

**Tests:** `src/webhook/automation/__tests__/` (workspace-config, issue-automation, pr-automation, scheduled-automation), `src/webhook/automation/handlers/__tests__/` (ci-failure-auto-fix, discussion-automation), `src/services/github/__tests__/pr-lookup.test.ts` (getPRNumberByHeadBranch, mergePullRequest).
