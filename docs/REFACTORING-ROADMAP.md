# Refactoring Roadmap (Long-Term)

This document describes the long-term refactoring plan for the numex codebase: goals, phases, and principles so the code stays **clean, extensible, and maintainable** over years.

See also: [REFACTORING-ANALYSIS.md](./REFACTORING-ANALYSIS.md) for detailed duplication and pattern analysis.

---

## 1. Long-Term Goals

- **Clear boundaries:** Domain vs infrastructure vs delivery (CLI, API, webhooks, workers). New features land in the right layer.
- **Single responsibility:** One reason to change per module; minimal duplication and “god” modules.
- **Testability:** Core logic unit-testable without DB/GitHub; integration tests explicit and few.
- **Extensibility:** New agent runtimes, event types, build strategies, or repositories = implement interface + register, not edit core flows.
- **Dependency rule:** Dependencies point inward (delivery → application → domain ← ports ← infrastructure).
- **Documented contracts:** Public APIs have clear types, errors, and idempotency so changes are safe and localized.

---

## 2. Phased Plan

### Phase 1: Foundation (3–6 months) — “Stop the bleeding”

**Goal:** One way to do each thing; no new duplication; shared contracts.

| Initiative | Status | Notes |
|------------|--------|------|
| Single error contract (`toErrorMessage` / `toError`) | ✅ Done | `utils/errors.ts`; CLI re-exports from `output.ts`. Catch blocks use `toErrorMessage(err)`. |
| Single webhook verify+parse | ✅ Done | `verifyAndParseWebhookBody()` in `utils/webhook-verification.ts`; both route files use it. |
| Remove deprecated exports | ✅ Done | Removed `agentService` alias from agent-process; removed `maxContextChars` from prompt-context-builder. |
| CI failure handler consolidation | ✅ Done | Single helper `startBuildAndFixIfEligible()` in ci-failure-auto-fix.handler. |
| Standardize container usage | ✅ Done | workflow.commands uses `container.projectService` / `container.taskService` consistently. |
| Repository consolidation | ✅ Done | Legacy `todo.repository.ts` deprecated; canonical export from `TodoRepository.new.js` / index. Full migration of callers to async interface can follow incrementally. |

**Exit criteria:** No duplicate webhook verify/parse; no duplicate `toErrorMessage`; no deprecated public APIs in use.

---

### Phase 2: Ports & Boundaries — ✅ Complete

**Goal:** Application and domain depend on interfaces; infrastructure implements them.

| Initiative | Status | Notes |
|------------|--------|------|
| Define ports for external systems | ✅ Done | `src/ports/`: `IWorkspaceResolver`, `IAgentRuntime`, `ITodoRepositoryFactory`. |
| Workspace resolution as a port | ✅ Done | `WorkspaceResolverAdapter` implements `IWorkspaceResolver`; CI failure handler uses `workspaceResolver.resolve()`. |
| Agent runtime port | ✅ Done | `IAgentRuntime` in `ports/IAgentRuntime.ts`; Cursor/Opencode services conform. |
| Container exposes ports | ✅ Done | `container.workspaceResolver`; handlers use port instead of projectService directly. |

**Exit criteria:** Key automation flows use ports; tests can mock container/adapters.

---

### Phase 3: Domain Clarity — ✅ Complete

**Goal:** Core rules live in a domain layer with no framework dependencies.

| Initiative | Status | Notes |
|------------|--------|------|
| Extract domain modules | ✅ Done | `src/domain/`: `domain/todo/types.ts` (TodoStatus, TodoPriority, TodoEntity), `domain/validation.ts`. |
| Validation in domain | ✅ Done | `validateTodoTitle()`, `isValidTodoStatus()`, `isValidTodoPriority()` in `domain/validation.ts`. |

**Exit criteria:** Domain types and validation available; services can adopt them incrementally.

---

### Phase 4: Scale & Evolve — ✅ Complete

**Goal:** New capabilities are additive; public API and decisions documented.

| Initiative | Status | Notes |
|------------|--------|------|
| Event-driven webhooks | ✅ Done | Already in place: `GitHubEventAutomationRegistry`; handlers register by event type. |
| Stable public API surface | ✅ Done | `docs/ARCHITECTURE.md` documents public API (config, container, types, errors, CLI). |
| Guidelines and ADRs | ✅ Done | `docs/decisions/ADR-001-ports-and-adapters.md`; architecture and dependency direction documented. |

---

## 3. Principles to Enforce

- **One place per concept:** One implementation of “resolve workspace,” “parse webhook,” “run agent,” “store todo.”
- **Dependency rule:** Dependencies point inward. Delivery → Application → Domain ← Ports ← Infrastructure.
- **Explicit contracts:** Public functions have clear types, thrown errors, and idempotency where relevant.
- **Testability:** Core and application logic testable with fakes; integration tests only where necessary.
- **Incremental migration:** Every refactor leaves the system working; prefer strangler pattern over big-bang rewrites.
- **No “temporary” duplication:** If you copy-paste “for now,” add a TODO with a ticket and target date to unify.

---

## 4. Phase 1 Completed (Summary)

Completed in this round:

1. **`toErrorMessage`** — Single implementation in `src/utils/errors.ts`; `src/cli/utils/output.ts` re-exports it. CLI and route catch blocks use it.
2. **Deprecations removed** — `agentService` alias removed from `agent-process.service.ts`; `maxContextChars` removed from `prompt-context-builder.ts` (callers use `maxContextTokens`).
3. **CI failure handler** — `startBuildAndFixIfEligible(repo, headBranch, workspacePath?)` in `ci-failure-auto-fix.handler.ts`; both `handleWorkflowRunCIFailureAutoFix` and `handleCheckSuiteCIFailureAutoFix` call it.
4. **Shared webhook pipeline** — `verifyAndParseWebhookBody(req, res, secret)` in `utils/webhook-verification.ts`; `webhook.routes.ts` and `workspace-webhook.routes.ts` use it with their respective secrets.
5. **Container usage** — `workflow.commands.ts` uses `container.projectService` and `container.taskService` consistently; catch blocks use `toErrorMessage(error)`.
6. **Error handling** — `toErrorMessage` used in workspace-webhook.routes, webhook.routes, prompt-context-builder, and ci-failure handler catch blocks.
7. **Repository consolidation** — Legacy `todo.repository.ts` marked `@deprecated`; canonical `TodoRepository` from `TodoRepository.new.js`; index exports both for backward compatibility.

### Phases 2–4 completed (summary)

- **Phase 2:** `src/ports/` (IWorkspaceResolver, IAgentRuntime, ITodoRepositoryFactory), `src/adapters/WorkspaceResolverAdapter.ts`, container.workspaceResolver; CI failure handler uses workspaceResolver.
- **Phase 3:** `src/domain/` (todo types, validation helpers).
- **Phase 4:** `docs/ARCHITECTURE.md`, `docs/decisions/ADR-001-ports-and-adapters.md`; webhook event dispatch already registry-based.

All phases are complete per the roadmap. Follow-up work can incrementally migrate remaining callers to ports/domain (e.g. more handlers using workspaceResolver, todo.service using domain validation).
