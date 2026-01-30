# Issue #52 – Clean Code Refactoring: Analysis & Verification

**Date:** 2026-01-30  
**Scope:** Logging, error handling, large files, code duplication (Issue #52).

---

## 1. Verification Summary

### 1.1 Console usage (logging)

| Metric | Claimed | Verified |
|--------|---------|----------|
| Console statements | 2,582+ in 161 files | **1,442** in **73 files** (under `src/` only) |
| Heaviest file | — | `src/webhook-server.ts`: **168** |

- **Pattern:** `console.log`, `console.error`, `console.warn`, `console.info`, `console.debug`.
- **Top files by count:** `webhook-server.ts` (168), `task.commands.ts` (130), `github.activities.ts` (93), `cursor-agent.service.ts` (63), `task.activities.ts` (62).

### 1.2 Catch / throw

| Metric | Claimed | Verified |
|--------|---------|----------|
| `catch` blocks | 548 in 148+ files | **444** in **87 files** (under `src/`) |
| `throw` statements | 226 in 54 files | **317** in **75 files** (under `src/`) |

- Slight difference in numbers is consistent with different regex/scopes (e.g. including tests or `throw new Error` vs `throw err`).

### 1.3 Large file: `src/webhook-server.ts`

| Item | Value |
|------|--------|
| Total lines | **2,710** (verified by reading file) |
| Exported handlers | **5:** `startAgentWorkflowForIssue`, `handleMentionCommandFromIssueComment`, `handleIssueComment`, `handlePullRequest`, `handlePRReview` |
| Console override | Lines **26–60:** custom `writeLog` + `originalConsole`, writes to `webhook.log` and forwards to console |
| DEPRECATED block | Lines **2358–2708** (~350 lines): entire block is inside `/* DEPRECATED ... DEPRECATED */` (commented out). Safe to **delete** to reduce size. |

**Route usage:**

- `src/api/routes/webhook.routes.ts` and `src/api/routes/workspace-webhook.routes.ts` import only the five handler functions above from `webhook-server.js`.
- No code references the deprecated `app.post('/github/event'|'/event/github')` handlers (they are commented).

---

## 2. Current Codebase State

### 2.1 Logger

- **Location:** `src/utils/logger.ts`.
- **Implementation:** Winston with file transports (`combined.log`, `error.log`, `access.log`), optional console in non-production, `LOG_LEVEL` / `LOG_DIR` env.
- **Exports:** `logger`, `log` (convenience: `error`, `warn`, `info`, `http`, `verbose`, `debug`, `silly`). No `log.log`; use `logger.info` or `log.info` for `console.log` replacement.
- **Usage:** Used in `src/api/middleware/error-handler.middleware.ts` for API errors. **Not** used in `webhook-server.ts`; that file uses the custom console override (lines 26–60).

### 2.2 Error handling

- **ApiError:** Defined in `src/api/middleware/error-handler.middleware.ts` (statusCode, code, details). Used by the same middleware.
- **Custom errors module:** **None.** No `src/utils/errors.ts` and no `src/errors/` directory. Ad-hoc `throw new Error(...)` and mixed patterns across services/activities.

### 2.3 Other large files (for context)

From codebase scan, other notable sizes (non-test, under `src/`):

- `src/cli/commands/task.commands.ts` – 737 lines  
- `src/cli/commands/agent.commands.ts` – 783 lines  
- `src/temporal/workflows/agent-coordination.workflow.ts` – 953 lines  
- `src/temporal/activities/github.activities.ts` – 734 lines  
- `src/services/cursor-agent.service.ts` – 790 lines  
- `src/api/routes/workspace-webhook.routes.ts` – 613 lines  

Issue #52 explicitly calls out decomposing **webhook-server.ts**; the above can be considered for later iterations.

---

## 3. Scope for Issue #52

1. **Logging refactor**
   - Replace `console.*` in `src/` with `src/utils/logger.ts` (Winston).
   - In `webhook-server.ts`: remove the global console override (lines 26–60) and use the central logger; optionally add a file transport or dedicated stream for webhook logs so behavior is preserved in a single place.

2. **Error handling**
   - Introduce `src/utils/errors.ts` (or `src/errors/`) with a small hierarchy (e.g. extend or re-export `ApiError`, add domain-specific errors if needed).
   - Use `ApiError` (or shared errors) in services, temporal activities/workflows, and API routes where appropriate; standardize catch/throw and logging.

3. **Large file: webhook-server.ts**
   - **Low-risk:** Delete the DEPRECATED commented block (lines 2358–2708) to reduce file size.
   - **Larger refactor:** Split handlers by event type (e.g. `src/webhooks/handlers/issue.handler.ts`, `pull-request.handler.ts`, etc.) and shared helpers in `src/webhooks/utils/`, keeping the same five exported functions (or exporting from a thin `webhook-server.ts` that re-exports).

4. **Routes**
   - Confirmed: `webhook.routes.ts` and `workspace-webhook.routes.ts` depend only on the five handler functions from `webhook-server`. No dependency on the deprecated block.

---

## 4. Risks / Uncertainties

- **Console override in webhook-server:** Replacing it with the central logger must keep “single log file” behavior for webhooks if that is required (e.g. `webhook.log` or equivalent via Winston transport).
- **Order of work:** Doing logging first (and switching webhook-server to the logger) simplifies later refactors and avoids double changes in the same lines.
- **Tests:** Any test that mocks or asserts on `console.*` will need to be updated to the logger (or a test double).

---

## 5. Recommended order of work

1. **Logger:** Wire `webhook-server.ts` to `src/utils/logger.ts`; remove console override; then replace `console.*` in the rest of `src/` in batches (e.g. by directory).
2. **Errors:** Add `src/utils/errors.ts` (or `src/errors/`), re-export or extend `ApiError`, then standardize in middleware, routes, services, and temporal code.
3. **webhook-server.ts:** Remove DEPRECATED block; then (optional) split into webhook handlers + utils as in the issue description.

---

## 6. Files referenced

| Purpose | Path |
|--------|------|
| Central logger | `src/utils/logger.ts` |
| Error middleware + ApiError | `src/api/middleware/error-handler.middleware.ts` |
| Webhook handlers (large file) | `src/webhook-server.ts` |
| Webhook API routes | `src/api/routes/webhook.routes.ts`, `src/api/routes/workspace-webhook.routes.ts` |
| Custom errors (to create) | `src/utils/errors.ts` or `src/errors/` |
