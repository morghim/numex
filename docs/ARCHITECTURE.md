# Architecture Overview

This document describes the high-level architecture of numex and the **public API surface** that external consumers and new code should rely on.

## Layers (target state)

```
  Delivery (CLI, API, Webhooks, Workers)
       ↓
  Application (orchestration, use cases)
       ↓
  Domain (entities, value objects, validation)
       ↑
  Ports (interfaces)
       ↑
  Infrastructure (repositories, GitHub, Temporal, adapters)
```

- **Delivery**: Express routes, CLI commands, Temporal workers, MCP servers. Thin: validate input, call application/container, format response.
- **Application**: Workflow starters, automation handlers, command handlers. Orchestrate domain and ports; no framework types in core.
- **Domain**: `src/domain/` — types and validation for todo, task, automation. No I/O.
- **Ports**: `src/ports/` — interfaces (IWorkspaceResolver, IAgentRuntime, ITodoRepositoryFactory). Implemented in adapters/infrastructure.
- **Infrastructure**: DB repositories, GitHub client, Temporal client, `WorkspaceResolverAdapter`, etc.

## Public API (stable surface)

Consumers (other packages, plugins, or internal modules that want a stable contract) should depend on:

| Area | Public entry | Notes |
|------|----------------|--------|
| **Config** | `config` from `config/index.js` | Environment-driven config. |
| **Container** | `container` from `container.js` | All services and ports (e.g. `container.github`, `container.workspaceResolver`). |
| **Types** | `types/index.js`, `domain/index.js`, `ports/index.js` | Shared types and domain concepts. |
| **Errors** | `toErrorMessage`, `toError` from `utils/errors.js` | Consistent error handling. |
| **CLI** | `numex` / `opencode-bridge` bin | CLI commands registered on the program. |

Internal modules (e.g. concrete repositories, specific handlers) may change without notice; prefer depending on ports and container.

## Key design decisions

- **Dependency injection**: Services and ports are accessed via `container` to allow testing and swapping implementations.
- **Ports and adapters**: External systems (workspace resolution, agent runtime, repositories) are behind interfaces in `src/ports/`; implementations live in `src/adapters/` or services.
- **Single webhook pipeline**: Webhook verification and body parsing are in `utils/webhook-verification.js`; both global and workspace routes use the same helper.
- **Event-driven webhooks**: GitHub events are dispatched via `GitHubEventAutomationRegistry`; new event types register a handler rather than editing a large switch.

See [decisions/ADR-001-ports-and-adapters.md](decisions/ADR-001-ports-and-adapters.md) for the rationale behind ports and adapters.
