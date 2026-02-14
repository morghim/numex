# Issue #83 — Task List

**These todos are tracked in the MCP Todo Server under list *Issue #83: Multi-language build/test + command factory and plugin registry* (project tag: `numex-issue-83`).**

Use the MCP todo server to list, update, and complete tasks for this initiative. The list below mirrors the same set of work items.

---

## Same list (tracked in MCP)

- **Plan** — 5 phases
- **Files to inspect** — Table: build.activities.ts, codebase-analysis.service.ts, command-run.service/repository, mention-command.handler.ts, webhook.helpers.ts, webhook.types.ts, check-tests/build-and-fix workflows, container.ts
- **Risks** — Polyglot repos, breaking Node/Make, plugin errors, security, DB; with mitigations
- **Test plan** — Unit (detector, factory, registry), integration (check-tests with Python/Go or Rust), regression (build and mention tests)
- **Rollback** — How to disable multi-language or plugin lookup and revert to current behavior
- **CRITICAL:** Workspace/ecosystem detector (no deps)
- **HIGH:** Python build/test, Go or Rust build/test (depend on detector)
- **HIGH:** Command factory; plugin contract + registry; refactor mention handler to use registry
- **MEDIUM:** Parsing/help for plugins; CommandRun/DB support for plugin names; optional mode→ecosystem registry; unit tests (Phase 4) — *completed in MCP*
- **LOW:** Integration tests (Python + Go/Rust fixtures); documentation (Phase 5) — *completed in MCP*
- **11 tasks:** List has 11+ tasks with priorities, estimates, exit criteria, and dependencies — *completed in MCP*
- **Dependencies:** Python/Go/Rust tasks depend on the detector; parsing/help and CommandRun/DB plugin support depend on the plugin registry task — *Python/Go/Rust→detector and parsing/help & CommandRun/DB→registry documented and set in MCP; completed*

---

*To view or update tasks: use the MCP Todo Server with list **Issue #83** (tag: `numex-issue-83`).*
