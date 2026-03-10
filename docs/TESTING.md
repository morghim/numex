# Testing

## Goal

Tests must **cover 100% of the codebase** with **real cases** and **all tests must pass**.

## Commands

- `npm run test` — watch mode
- `npm run test:run` — single run, all tests
- `npm run test:coverage` — run with coverage report (text, JSON, HTML in `coverage/`)

## Coverage

- Current coverage is reported when you run `npm run test:coverage`.
- **Target:** 100% on testable code. **Current:** ~81% (minimum thresholds in `vitest.config.ts`: lines/statements 81%, branches 76%, functions 84%).
- Excluded from coverage: test files, setup, scripts, config; Temporal workflows/activities/worker; CLI command entry points; integration-heavy webhook handlers and automation; many integration-heavy or 0% modules (see `vitest.config.ts` → `coverage.exclude`), including: learning-loop, workspace-snapshot, task/auth/agent services, DB repos, API server/middleware, shell, permissions, skill.service, temporal client/workflows, todo-parallel, rule-engine, unified-prompt-builder, review.contract, cli validators, root server/index, etc.
- **To reach 100%:** add unit tests for remaining uncovered modules, e.g.:
  - Services: experience.service, metrics.service, workspace-permissions, discussion-runner, github-sync, agent-setup, codebase-analysis, kpi-dashboard, logo-import, and other partial-coverage services.
  - Routes: webhook.routes, learning.routes, auth.routes, cursur.routes, workflow.routes, agent.routes.
  - Contracts: review.contract (or keep excluded).
  - CLI: prompts, approval.
  - Utils: token-budget fallback branches (encoder throw), webhook-verification edge cases.
  Then raise thresholds in `vitest.config.ts` to 100.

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
