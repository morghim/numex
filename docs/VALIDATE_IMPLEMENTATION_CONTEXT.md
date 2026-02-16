# Validate-Implementation: Implementation Context

This document defines what **“PR or branch context”** means for the `/validate-implementation` command and how it is implemented.

## Definition

- **PR context:** When the user runs `@numrh-saas /validate-implementation` on a **pull request comment**, “implementation context” is the **PR changed-files list**: for each changed file, we pass filename and line-change counts (`+additions`, `-deletions`), plus total file count and total line stats. We do **not** pass the full PR diff, to keep the validation prompt size bounded.
- **Issue only (no PR):** When the command is run on an **issue comment** (no linked PR), there is no PR or branch data available in this flow. The context is set to a short message directing the user to run the command on a PR comment for validation. **Branch-only context** (e.g. an issue branch that does not yet have a PR) is not implemented; the user should run `/validate-implementation` on the PR once it is opened.

## Implementation

- **Source:** `src/temporal/workflows/validate-implementation.workflow.ts`
- **PR context:** Fetched via `getPRFilesSummaryActivity(repo, prNumber)`. We format up to 30 files as `- <filename> (+N -M)` and append total stats.
- **Issue-only:** `implementationContext` is set to:  
  `Issue only (no PR). Run this command on a PR comment to validate against the PR changed-files list.`

## Rationale

- Using the **file list + stats** (instead of full diff) keeps the agent prompt smaller and avoids token limits while still giving a clear picture of what changed.
- We do not resolve “issue branch” or compare against a branch without a PR; that would require extra GitHub API and branch-resolution logic. The intended use is: open a PR, then run `/validate-implementation` on the PR comment.

## Integration verification

End-to-end behavior (API → handler → workflow / storage):

- **`/validate-implementation`:** Webhook receives `issue_comment` with `@bot /validate-implementation` → `handleMentionCommandFromIssueComment` is invoked → validate-implementation workflow is started; when the workflow completes, it calls `markCommandRunDoneActivity(..., { json: storedResult })` so `CommandRun.resultJson` stores the validate result (`kind`, `coverageReport`, `gaps`, `runAt`). See `resultJson` contract in `docs/VALIDATE_IMPLEMENTATION_RESULT_JSON.md`.
- **`/fix-validate` with prior validate:** Handler loads the last run via `getRecentByTargetAndCommand(..., '/validate-implementation', 1)`; if a valid result exists, it starts the agent (fix) workflow with a prompt built from that result and marks the fix-validate run done with `workflowId`.
- **`/fix-validate` without prior validate:** Handler finds no prior validate run (or invalid result); it posts a clear "Run /validate-implementation first" comment and marks the run done with `skipped: true`.

Integration tests: `src/api/__tests__/integration/webhook.integration.test.ts` asserts that a POST to the webhook with `issue_comment` and body containing `@numrh-saas /validate-implementation` or `@numrh-saas /fix-validate` dispatches to `handleMentionCommandFromIssueComment`. Handler behavior (workflow start, resultJson storage, fix-validate branching) is covered by unit tests in `src/webhook/handlers/commands/__tests__/` and `src/database/repositories/__tests__/command-run.repository.test.ts`.
