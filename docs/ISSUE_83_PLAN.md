# Issue #83: Execution Plan (5 Phases)

**Title:** Multi-language build/test + command factory and plugin registry for extensible commands  
**Tracked in MCP:** List “Issue #83” (project tag: `numex-issue-83`)

---

## Phase 1 — Workspace / ecosystem detector (no deps) ✅ DONE

- **Goal:** Detect which language/ecosystem manifests exist in a workspace root (no dependency on codebase-analysis or other services).
- **Deliverables:**
  - `detectEcosystems(workspacePath)` → `{ ecosystems, primary }`
  - Support: node, python, go, rust, make (via manifest files: package.json, pyproject.toml, requirements.txt, go.mod, Cargo.toml, Makefile)
  - Zero new runtime dependencies (fs + path only)
- **Location:** `src/services/workspace-ecosystem.detector.ts`, unit tests in `src/services/__tests__/workspace-ecosystem.detector.test.ts`

---

## Phase 2 — Multi-language build/test runners ✅ DONE

- **Goal:** Use the detector in build activities; add runners for Python and Go/Rust.
- **Deliverables:**
  - `runBuildChecksActivity` calls `detectEcosystems` first; ecosystem selection drives command choice
  - Python: pip / poetry / pipenv + pytest
  - Go: `go build ./...`, `go test ./...`
  - Rust: `cargo build`, `cargo test`
  - Node and Makefile keep existing `detectProject` flow
- **Location:** `src/temporal/activities/build.activities.ts` (`getCommandsForEcosystem`, integration with detector)

---

## Phase 3 — Command factory; plugin contract + registry; mention handler refactor ✅ DONE

- **Goal:** Single abstraction for command dispatch; plugin contract and registry; mention handler uses registry.
- **Deliverables:**
  - Command registry: `registerCommand(name, handler, meta?)`, `getCommand(name)`, `listCommands()`, `hasCommand(name)`
  - Plugin contract: name, handler `(ctx: CmdContext) => Promise<void>`, optional meta (description, worksOn)
  - All built-in commands registered; mention handler dispatches via `getCommand(parsed.command)` → `entry.handler(ctx)`
  - Idempotency and comment replies unchanged for all commands (including future plugin commands)
- **Location:** `src/webhook/command-registry.ts`, `src/webhook/handlers/commands/index.ts` (`registerBuiltInCommands`), `src/webhook/handlers/mention-command.handler.ts`

---

## Phase 4 — Parsing/help for plugins; CommandRun/DB support for plugin names (MEDIUM)

- **Goal:** Allow plugin-registered commands in parsing and help; store plugin command names in CommandRun/DB.
- **Deliverables:**
  - Parsing accepts plugin command names (e.g. extend regex or derive from `listCommands()`)
  - Help text (e.g. `/help`) includes plugin commands from registry metadata
  - CommandRun/DB: support plugin command names (e.g. extend `CommandType` or store as string)
- **Location:** `src/webhook/utils/webhook.helpers.ts` (parseMentionCommand, formatHelp), `src/database/repositories/command-run.repository.ts`, `src/services/command-run.service.ts`

---

## Phase 5 — Integration tests and documentation (LOW) ✅ DONE

- **Goal:** Integration tests for Python/Go/Rust fixtures; brief docs for detector, registry, and plugins.
- **Deliverables:**
  - Integration tests: `build.activities.integration.test.ts` with Python/Go/Rust fixtures; `execCommand` mocked; correct commands asserted.
  - Regression: existing build and mention tests remain green.
  - Documentation: [ISSUE_83_DOCS.md](ISSUE_83_DOCS.md) — how to add a plugin command, how ecosystem selection works; [ISSUE_83_ROLLBACK.md](ISSUE_83_ROLLBACK.md) for rollback.

---

## Summary

| Phase | Scope                         | Status   |
|-------|-------------------------------|----------|
| 1     | Ecosystem detector            | ✅ Done  |
| 2     | Python/Go/Rust build/test     | ✅ Done  |
| 3     | Command registry + handler    | ✅ Done  |
| 4     | Parsing/help + DB plugin names| ✅ Done  |
| 5     | Integration tests + docs      | ✅ Done  |

Tasks are tracked in the MCP Todo Server under list **Issue #83** (tag: `numex-issue-83`).
