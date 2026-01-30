# Clean Code Refactor – Analysis & Scope

**Task reference:** Issue #52 – Comprehensive Clean Code Refactoring  
**Date:** 2026-01-30

---

## 1. Executive Summary

The codebase was analyzed to verify the problems described in the FINAL_SUMMARY and to define a concrete scope for:

1. **Logging refactor** – Replace `console.*` with a centralized Winston-based logger.
2. **Error handling standardization** – Use `ApiError` and a small custom error hierarchy.
3. **Large file decomposition** – Split `src/webhook-server.ts` into smaller modules.

Findings: the described issues are real; numbers differ slightly when scoped to `src/` only. Winston and a logger utility already exist; the main work is **adoption** (logging + errors) and **splitting** (webhook-server).

---

## 2. Verified Metrics (src/ only)

| Metric | Task claim | Verified (src/) | Notes |
|--------|------------|-----------------|--------|
| `console.log/error/warn/info/debug` | 2,582+ in 161 files | **1,442 in 73 files** | Excludes `scripts/`, `frontend/`, `tests/`; count is for `src/` |
| `catch` blocks | 548 in 148+ files | **444 in 87 files** | Same scope |
| `throw` statements | 226 in 148+ files | **317 in 75 files** | Broader pattern (e.g. `throw new`) |
| `webhook-server.ts` size | 2,611+ lines | **~2,457 lines** | Excludes trailing comment block |

---

## 3. Logging Refactor

### 3.1 Current state

- **Winston** is in `package.json` (`"winston": "^3.11.0"`).
- **Central logger:** `src/utils/logger.ts`:
  - Winston logger with file transports (`combined.log`, `error.log`, `access.log`).
  - Console transport in non-production.
  - Exports `logger` and `log` (error, warn, info, http, verbose, debug, silly).
- **Usage:** Only **6 files** import the logger:
  - `src/api/middleware/error-handler.middleware.ts`
  - `src/api/middleware/request-logger.middleware.ts`
  - `src/api/server.ts`
  - `src/api/routes/workspace-webhook.routes.ts`
  - `src/services/task.service.ts`
  - `src/temporal/activities/task.activities.ts`
- **webhook-server.ts** (lines 27–61): custom console-to-file wiring (writes to `webhook.log` and forwards to original console). Task: preserve behavior but integrate with the centralized logger.

### 3.2 Scope

- Replace `console.log` / `console.error` / `console.warn` / `console.info` / `console.debug` with `logger` (or `log`) in **all 73 files** under `src/` that still use them.
- In **webhook-server.ts**: remove the global console override; use the centralized logger and, if needed, a dedicated transport or child logger for webhook events so existing “one place” webhook logging is preserved.
- Ensure **error-handler middleware** keeps using the logger (already does).

### 3.3 High-impact files (by console usage)

- `src/webhook-server.ts` – 168
- `src/temporal/activities/github.activities.ts` – 93
- `src/services/github.ts` – 53
- `src/cli/commands/agent.commands.ts` – 52
- `src/services/cursor-agent.service.ts` – 63
- `src/temporal/activities/task.activities.ts` – 62
- `src/cli/commands/task.commands.ts` – 130
- Plus remaining files in services, temporal, cli, api.

---

## 4. Error Handling Standardization

### 4.1 Current state

- **ApiError** is defined in `src/api/middleware/error-handler.middleware.ts`:
  - `message`, `statusCode` (default 500), optional `code`, `details`.
  - Used by the Express error handler for API routes.
- No **custom error hierarchy** in `src/utils/errors.ts` or `src/errors/`.
- Many **ad-hoc** `throw new Error(...)` and `catch (e)` with inconsistent logging and propagation in:
  - `src/services/`
  - `src/temporal/activities/`
  - `src/temporal/workflows/`

### 4.2 Scope

- Add **`src/utils/errors.ts`** (or `src/errors/index.ts`) with:
  - Re-export or extend `ApiError` for API use.
  - Optional subclasses (e.g. `ValidationError`, `NotFoundError`, `ConflictError`) for semantic handling.
  - Keep compatibility with existing `ApiError` in the middleware.
- Standardize **patterns** in services and temporal code:
  - Use `ApiError` (or custom classes) where an HTTP status or code is meaningful.
  - In catch blocks: log once (via logger), then rethrow or return a structured error instead of ad-hoc messages.
- Do **not** change every `throw` in one pass; do it incrementally (e.g. by module or when touching code).

---

## 5. Large File Decomposition – webhook-server.ts

### 5.1 Current state

- **`src/webhook-server.ts`** is ~2,457 lines.
- **Routing** lives in `src/api/routes/webhook.routes.ts`; it imports handlers from `webhook-server.ts`.
- **webhook-server.ts** contains:
  - Console-to-file setup (lines 27–61).
  - **Exported handlers:**  
    `startAgentWorkflowForIssue`, `handleMentionCommandFromIssueComment`, `handleIssueComment`, `handlePullRequest`, `handlePRReview`.
  - **Internal helpers:**  
    `parseMentionCommand`, `stripMentionAndCommand`, `truncateForGitHub`, `runWithTimeout`, `verifyAgentReviewSubmission`, `resolveSnapshotWorkspaceForIssue`, `runAllowlistedChecks`, `isBotUser`, `createPRCheckoutSnapshot`, `collectRightSideLinesFromPatch`, `getPRDiffLineMap`, `formatCommentWithCodeSnippets`, `formatAlreadyProcessed`, `formatProcessing`, `formatStatus`, `getPRFilesSummary`, `getIssueDetailsForPrompt`, `getPRDetailsForPrompt`, `handleIssueOpened`.
  - A large **DEPRECATED** block (old route handlers) at the end; can be removed or kept only in version control history.

### 5.2 Suggested structure

- **`src/webhooks/`** (new):
  - **`handlers/`**
    - `issue.handler.ts` – issue opened/labeled, `startAgentWorkflowForIssue`, `handleIssueOpened`.
    - `issue-comment.handler.ts` – `handleIssueComment`, `handleMentionCommandFromIssueComment` (and mention/command parsing if desired).
    - `pull-request.handler.ts` – `handlePullRequest`.
    - `pr-review.handler.ts` – `handlePRReview`.
    - Optional: `index.ts` re-exporting all handlers for `webhook.routes.ts`.
  - **`utils/`**
    - `formatters.ts` – `formatCommentWithCodeSnippets`, `formatAlreadyProcessed`, `formatProcessing`, `formatStatus`, `truncateForGitHub`.
    - `pr-diff.ts` – `collectRightSideLinesFromPatch`, `getPRDiffLineMap`, `getPRFilesSummary`.
    - `prompts.ts` – `getIssueDetailsForPrompt`, `getPRDetailsForPrompt`.
    - `snapshot.ts` – `resolveSnapshotWorkspaceForIssue`, `createPRCheckoutSnapshot`.
    - `validation.ts` – `runAllowlistedChecks`, `isBotUser`, `verifyAgentReviewSubmission`, `runWithTimeout`.
  - **`webhook-server.ts`** (or `index.ts`): thin re-exports so `webhook.routes.ts` can keep importing from one place, or point routes to `webhooks/handlers` and remove the monolith.

### 5.3 Scope

- Create `src/webhooks/` and the above modules; move code from `webhook-server.ts` with minimal behavior change.
- Preserve **webhook.routes.ts** imports (switch to new paths or barrel).
- Remove or trim the DEPRECATED block in `webhook-server.ts` once routes are confirmed working.
- Integrate webhook logging with the centralized logger when doing the logging refactor.

---

## 6. File Size Check (Large Files in src/)

Approximate line counts (from grep/newline count where run):

| File | Lines (approx) |
|------|-----------------|
| `src/webhook-server.ts` | ~2,457 |
| Other large files | To be listed if needed (e.g. `github.activities.ts`, `task.commands.ts`) |

Only **webhook-server.ts** is in the “very large” range that justifies decomposition in this task.

---

## 7. Risks and Constraints

- **Logging in webhook-server:** The current console override affects global `console`. Replacing it with the centralized logger must keep logs attributable to webhook events (e.g. same file or a dedicated transport) so existing debugging and ops workflows are preserved.
- **Error handling:** Changing throws to `ApiError` (or custom classes) in activities/workflows can affect Temporal retry/serialization. Prefer small, backward-compatible steps and avoid changing workflow signatures unnecessarily.
- **Decomposition:** Moving code out of `webhook-server.ts` can create circular dependencies (e.g. handlers ↔ utils ↔ services). Introduce layers (e.g. handlers → services, handlers → webhook utils only) and split in small PRs.

---

## 8. Recommended Order of Work

1. **Logging**
   - Introduce logger in high-traffic modules first (webhook-server, temporal activities, api routes), then the rest of `src/`.
   - Integrate webhook-server with the centralized logger and remove global console override.
2. **Errors**
   - Add `src/utils/errors.ts` (and optional subclasses).
   - Migrate API routes and one service/activity at a time to use structured errors and consistent catch/log/rethrow.
3. **Decomposition**
   - After logging (and optionally errors) touch webhook-server, extract webhook utils and handlers into `src/webhooks/`, then slim down `webhook-server.ts`.

---

## 9. How to Test

- **Build:** `npm run build`
- **Unit tests:** `npm test`
- **Manual:** Trigger GitHub webhooks (ping, issue_comment, pull_request) and confirm logs appear in the expected files and that behavior is unchanged.
- **Regression:** Run any existing integration tests for webhooks and API routes.

---

## 10. Files to Touch (Summary)

- **Logging:** 73 files in `src/` that use `console.*` (plus `src/utils/logger.ts` if adding webhook transport).
- **Errors:** `src/api/middleware/error-handler.middleware.ts`, new `src/utils/errors.ts`; then services/activities as needed.
- **Decomposition:** New `src/webhooks/**`; `src/webhook-server.ts`; `src/api/routes/webhook.routes.ts` (import path updates).

This document can be updated as the refactor progresses (e.g. exact file list per phase, or moving to `src/errors/` instead of `src/utils/errors.ts`).
