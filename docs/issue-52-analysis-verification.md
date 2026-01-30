# Issue #52 – Clean Code Refactoring: Analysis & Verification

**Date:** 2026-01-30  
**Scope:** Logging, error handling, large files, code duplication (Issue #52).

---

## 1. Verification Summary

### 1.1 Console usage (logging)

| Metric | Claimed | Verified (src/ only) |
|--------|---------|----------------------|
| Console statements | 2,582+ in 161 files | **22** literal `console.(log|error|warn|info|debug)` in **3 files** (excluding logger’s own patch) |
| Where | — | `src/cli/utils/output.ts` (13), `src/services/pr-reviewer.ts` (1 comment), `src/utils/logger.ts` (patch only) |

- **Note:** Under `src/`, most logging is already via `logger` or `webhookLogger`. Remaining console usage is mainly in **CLI output** (`src/cli/utils/output.ts`) for user-facing tables/JSON/success messages; that is intentional for CLI stdout. `webhook-server.ts` uses `webhookLogger` and `patchConsoleForWebhook()` (no raw console in handler code).
- **Pattern:** Remaining: `console.log`, `console.error`, `console.warn` in `output.ts`; elsewhere use `logger`/`webhookLogger`.

### 1.2 Catch / throw

| Metric | Claimed | Verified (src/) |
|--------|---------|-----------------|
| `catch` blocks | 548 in 148+ files | **424** in **87 files** |
| `throw` statements | 226 in 54 files | **339** in **81 files** |

- API layer is normalized (asyncHandler, ApiError/toApiError, logger). See `docs/CATCH_THROW_NORMALIZATION.md`. Services, activities, and webhook handlers still use mixed patterns; incremental normalization is out of scope for the initial pass.

### 1.3 Large file: `src/webhook-server.ts`

| Item | Value |
|------|--------|
| Total lines | **2,328** (verified 2026-01-30; DEPRECATED block already removed) |
| Exported handlers | **5:** `startAgentWorkflowForIssue`, `handleMentionCommandFromIssueComment`, `handleIssueComment`, `handlePullRequest`, `handlePRReview` |
| Logging | Uses `webhookLogger` from `src/utils/logger.js` and `patchConsoleForWebhook()` so all console output goes to `webhook.log`. No inline console override. |
| DEPRECATED block | **Removed.** File no longer contains commented DEPRECATED route block. |

**Route usage:**

- `src/api/routes/webhook.routes.ts` and `src/api/routes/workspace-webhook.routes.ts` import only the five handler functions above from `webhook-server.js`.
- No duplicate route block in this file.

### 1.4 Other large files (line counts verified under `src/`)

| File | Lines |
|------|--------|
| `src/webhook-server.ts` | 2,328 |
| `src/temporal/workflows/agent-coordination.workflow.ts` | 1,024 |
| `src/cli/commands/agent.commands.ts` | 877 |
| `src/services/cursor-agent.service.ts` | 843 |
| `src/cli/commands/task.commands.ts` | 794 |
| `src/temporal/activities/github.activities.ts` | 762 |
| `src/api/routes/workspace-webhook.routes.ts` | 677 |

---

## 2. Current Codebase State

### 2.1 Logger

- **Location:** `src/utils/logger.ts`.
- **Implementation:** Winston with file transports (`combined.log`, `error.log`, `access.log`), optional console in non-production, `LOG_LEVEL` / `LOG_DIR` env. Also exports `webhookLogger` (writes to `webhook.log`) and `patchConsoleForWebhook()` to redirect console to webhook logger.
- **Exports:** `logger`, `log` (convenience: `error`, `warn`, `info`, `http`, `verbose`, `debug`, `silly`), `webhookLogger`, `patchConsoleForWebhook`. Use `logger.info` or `log.info` for `console.log` replacement.
- **Usage:** Used in `src/api/middleware/error-handler.middleware.ts` for API errors. **webhook-server.ts** uses `webhookLogger` and calls `patchConsoleForWebhook()` at startup so all console output from that process goes to `webhook.log`.

### 2.2 Error handling

- **ApiError:** Defined in `src/utils/errors.ts` (statusCode, code, details). Re-exported from `src/api/middleware/error-handler.middleware.ts`. Used by error-handler middleware and API routes.
- **Custom errors module:** `src/utils/errors.ts` exists with `ApiError`, `ApiErrorResponse`, `isApiError()`, `toApiError()`. See `docs/CATCH_THROW_NORMALIZATION.md` for API-layer normalization; services/activities still use mixed patterns.

### 2.3 Other large files (for context)

See table in §1.4. Issue #52 explicitly calls out decomposing **webhook-server.ts** (still the largest at 2,328 lines); the other files above can be considered for later iterations.

---

## 3. Scope for Issue #52

1. **Logging refactor**
   - Replace `console.*` in `src/` with `src/utils/logger.ts` (Winston).
   - In `webhook-server.ts`: remove the global console override (lines 26–60) and use the central logger; optionally add a file transport or dedicated stream for webhook logs so behavior is preserved in a single place.

2. **Error handling**
   - Introduce `src/utils/errors.ts` (or `src/errors/`) with a small hierarchy (e.g. extend or re-export `ApiError`, add domain-specific errors if needed).
   - Use `ApiError` (or shared errors) in services, temporal activities/workflows, and API routes where appropriate; standardize catch/throw and logging.

3. **Large file: webhook-server.ts**
   - **Done:** DEPRECATED block already removed; file is 2,328 lines.
   - **Optional:** Split handlers by event type (e.g. `src/webhooks/handlers/issue.handler.ts`, `pull-request.handler.ts`, etc.) and shared helpers in `src/webhooks/utils/`, keeping the same five exported functions (or re-export from a thin `webhook-server.ts`).

4. **Routes**
   - Confirmed: `webhook.routes.ts` and `workspace-webhook.routes.ts` depend only on the five handler functions from `webhook-server`. No dependency on the deprecated block.

---

## 4. Risks / Uncertainties

- **Console override in webhook-server:** Replacing it with the central logger must keep “single log file” behavior for webhooks if that is required (e.g. `webhook.log` or equivalent via Winston transport).
- **Order of work:** Doing logging first (and switching webhook-server to the logger) simplifies later refactors and avoids double changes in the same lines.
- **Tests:** Any test that mocks or asserts on `console.*` will need to be updated to the logger (or a test double).

---

## 5. Recommended order of work

1. **Logger:** Done for API and webhook: `webhook-server.ts` uses `webhookLogger` and `patchConsoleForWebhook()`. Remaining `console.*` is mainly in `src/cli/utils/output.ts` (CLI stdout); optional to keep for UX or switch to logger with a CLI transport.
2. **Errors:** `src/utils/errors.ts` exists with ApiError, toApiError, isApiError. API layer normalized; services/activities incremental.
3. **webhook-server.ts:** DEPRECATED block removed. Optional: split into handlers + utils.

---

## 6. Files referenced

| Purpose | Path |
|--------|------|
| Central logger | `src/utils/logger.ts` |
| Custom errors (ApiError, toApiError) | `src/utils/errors.ts` |
| Error middleware (uses errors.ts) | `src/api/middleware/error-handler.middleware.ts` |
| Webhook handlers (large file) | `src/webhook-server.ts` |
| Webhook API routes | `src/api/routes/webhook.routes.ts`, `src/api/routes/workspace-webhook.routes.ts` |
| Catch/throw normalization doc | `docs/CATCH_THROW_NORMALIZATION.md` |
