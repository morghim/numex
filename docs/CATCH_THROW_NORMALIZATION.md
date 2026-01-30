# Catch/Throw Normalization Summary

## Scope

Normalized API-layer catch/throw patterns so that:

- API routes use **asyncHandler** and **ApiError** (or **toApiError**) so the central error-handler middleware and logger handle all errors.
- Catch blocks use the **Winston logger** instead of `console.*`.
- Unknown errors are converted to **ApiError** via **toApiError()** for consistent HTTP responses.

## Changes

### 1. `src/utils/errors.ts`

- **`isApiError(err: unknown): err is ApiError`** – type guard for ApiError.
- **`toApiError(err, defaultMessage?, statusCode?, code?)`** – normalizes any thrown value to ApiError; returns existing ApiError unchanged.

### 2. API routes

- **workflow.routes.ts** – All handlers wrapped in `asyncHandler`. Catch blocks throw `toApiError(...)` or `new ApiError(...)` instead of `res.status(500).json(...)`. Removed `console.error`.
- **agent.routes.ts** – Same pattern; `console.warn`/`console.error` replaced with `logger.warn`/`logger.error`.
- **settings.routes.ts** – Same pattern; handlers use `asyncHandler` and `toApiError` in catch.
- **auth.routes.ts** – Login catch uses `logger.error` instead of `console.error`; error type `unknown` and safe message extraction.
- **project.routes.ts** – All `console.log`/`console.warn`/`console.debug`/`console.error` in `getAllProjects` and create/delete handlers replaced with `logger.info`/`logger.warn`/`logger.debug`/`logger.error`; catch variables typed as `unknown` where appropriate.
- **webhook.routes.ts** – Middleware and handlers use `logger` instead of `console.*`. Main handler catch uses `toApiError(error)` and `next(apiErr)` so the error-handler middleware returns a consistent JSON error and logs via the central logger.
- **backlog.routes.ts** – GET status handler catch uses `catch (err: unknown)` and `throw toApiError(err, 'Workflow not found or not completed', 404, 'WORKFLOW_NOT_FOUND')` so asyncHandler forwards to the error-handler middleware.
- **workspace-webhook.routes.ts** – Main POST /event handler catch uses `catch (error: unknown)` and `next(toApiError(error, ...))` for consistent API error responses. All other catch blocks use `unknown` and safe message extraction (`error instanceof Error ? error.message : String(error)`).

### 3. Patterns to reuse

- **API route handler:** wrap in `asyncHandler(async (req, res) => { ... })`. In catch, use `throw toApiError(err, 'User message', 500, 'CODE')` or `throw new ApiError(...)`.
- **Logging:** use `logger.error` / `logger.warn` / `logger.info` / `logger.debug` from `src/utils/logger.js` instead of `console.*`.
- **Catch typing:** prefer `catch (err: unknown)` and use `err instanceof Error ? err.message : String(err)` for messages.

## Codebase-wide stats (src/)

| Pattern   | Count | Files |
|----------|-------|-------|
| `catch (`| ~424  | 87    |
| `throw ` | ~338  | 80    |

Most catch/throw live in services, Temporal activities, CLI, and webhook handlers; the API layer is fully normalized (see below).

## Guidelines for non-API code

- **Services / activities / CLI:** Prefer `catch (err: unknown)` and log with `logger` from `src/utils/logger.js`. Use `throw new Error(...)` or domain-specific errors; use `ApiError` only when the error will reach the Express error-handler (e.g. from an API route).
- **Logging in catch:** Use `logger.error` / `logger.warn` with `err instanceof Error ? err.message : String(err)` (and `err.stack` for errors). Avoid empty catch blocks; at least log or rethrow.
- **Propagating to API:** When calling from an API route handler, convert with `toApiError(err, message, statusCode, code)` and `throw` (or `next(apiErr)` if the handler is not wrapped in asyncHandler).

## Out of scope (incremental)

- Non-API code (Temporal activities, services, CLI, webhook-server.ts) still uses a mix of `throw new Error(...)` and local catch blocks; normalization there can be done incrementally.
- This pass focused on API routes and the shared error utilities used by the API layer.

## Completion

API-layer catch/throw normalization is **complete** for all routes under `src/api/`:

- All API route files use **asyncHandler**, **ApiError** or **toApiError**, and **logger** (no `console.*` in route handlers).
- Catch blocks use **unknown** and safe message extraction; errors are passed to the central error-handler via **throw** or **next(toApiError(...))**.
- Shared utilities: `src/utils/errors.ts` (ApiError, toApiError, isApiError) and `src/api/middleware/error-handler.middleware.ts`.
- Documentation example in `src/database/repositories/README.md` (transactions) updated to use `catch (err: unknown)`, `logger.error`, and rethrow.

**Todo status:** Catch/throw normalization (medium priority) completed: API layer fully normalized; guidelines and utilities in place; non-API code remains incremental/future work.
