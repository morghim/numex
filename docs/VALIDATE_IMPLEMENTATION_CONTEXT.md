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
