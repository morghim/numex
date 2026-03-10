# Testing

## Goal

Tests must **cover 100% of the codebase** with **real cases** and **all tests must pass**.

## Commands

- `npm run test` — watch mode
- `npm run test:run` — single run, all tests
- `npm run test:coverage` — run with coverage report (text, JSON, HTML in `coverage/`)

## Coverage

- Current coverage is reported when you run `npm run test:coverage`.
- Excluded from coverage: test files (`**/*.test.ts`, `**/*.spec.ts`, `**/__tests__/**`), setup files, scripts, config files.
- To move toward 100%: add real-case tests for uncovered files, then enable `thresholds` in `vitest.config.ts` (e.g. `lines: 100`, `functions: 100`) and raise them as coverage improves.

## Real-case tests added (refactor / new code)

These cover the refactored and new modules with realistic scenarios:

| Area | File | What’s covered |
|------|------|-----------------|
| Webhook verification | `src/utils/__tests__/webhook-verification.test.ts` | `verifyAndParseWebhookBody`: body not Buffer (500), invalid signature (401), invalid JSON (400), valid Buffer + JSON (200), header case |
| Domain validation | `src/domain/__tests__/validation.test.ts` | `validateTodoTitle`, `isValidTodoStatus`, `isValidTodoPriority` (valid/invalid, bullets, ellipsis, placeholders) |
| Domain todo types | `src/domain/__tests__/todo-types.test.ts` | `TODO_STATUSES`, `TODO_PRIORITIES` |
| Workspace resolver | `src/adapters/__tests__/WorkspaceResolverAdapter.test.ts` | Override vs repo lookup, project found/missing, singleton (mocked `projectService`) |
| Errors | `src/utils/__tests__/errors.test.ts` | `toErrorMessage`, `toError`, `execErrorDetails` (existing) |

## Workspace webhook routes

`src/api/routes/__tests__/workspace-webhook.routes.test.ts` mocks `verifyAndParseWebhookBody` and `getWorkspaceWebhookSecret` so route tests pass without hitting real verification or config.

## Enforcing 100% coverage

1. Add tests for all uncovered branches and files (prioritize ports, adapters, domain, then services and handlers).
2. In `vitest.config.ts` under `coverage`, set for example:
   - `lines: 100`
   - `functions: 100`
   - `statements: 100`
   - `branches: 100`
3. Run `npm run test:coverage` and fix any failing thresholds by adding or adjusting tests.
