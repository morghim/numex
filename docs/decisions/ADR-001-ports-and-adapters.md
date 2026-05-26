# ADR-001: Ports and Adapters (Hexagonal Architecture)

## Status

Accepted.

## Context

The codebase needed a clear way to:

- Resolve workspace path from a GitHub repo (and optional override) in multiple places (CI failure handler, discussion handler, etc.) without duplicating logic or depending directly on `projectService` in automation code.
- Allow tests to swap implementations (e.g. fake workspace resolver, in-memory todo repository).
- Keep application and domain logic free of infrastructure details so that changing DB or GitHub client does not force edits to business rules.

## Decision

We introduce a **ports and adapters** (hexagonal) style:

1. **Ports** (`src/ports/`): Interfaces that define how the application talks to the outside world:
   - `IWorkspaceResolver`: resolve workspace path from repo (+ optional override).
   - `IAgentRuntime`: run agent and collect response (implemented by Cursor/Opencode services).
   - `ITodoRepositoryFactory`: obtain a todo repository for a workspace (for future use).

2. **Adapters** (`src/adapters/`): Concrete implementations of ports that use existing services:
   - `WorkspaceResolverAdapter`: implements `IWorkspaceResolver` using `projectService.getProjectByGithubRepo`.

3. **Container**: Exposes ports (e.g. `container.workspaceResolver`) so that application code and handlers depend on the interface, not the adapter. Tests can replace the container or the adapter with mocks.

4. **Usage**: Automation handlers (e.g. CI failure auto-fix) call `workspaceResolver.resolve(repo, workspacePath)` instead of inlining `projectService.getProjectByGithubRepo`. New features that need workspace resolution use the same port.

## Consequences

- **Pros**: Single place for workspace resolution logic; testable with fakes; clear dependency direction (handlers → port ← adapter → projectService).
- **Cons**: Extra indirection and files; developers must remember to use the port from the container instead of calling `projectService` directly in new automation code.
- **Follow-up**: Migrate other call sites (e.g. discussion handler) to use `container.workspaceResolver`; add more ports (e.g. `IWorkflowStarter`) as needed.
