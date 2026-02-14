# Issue #83 — Risks and Mitigations

Risks for multi-language build/test, command factory, and plugin registry, with mitigations.

---

## 1. Polyglot repos

**Risk:** Repos with multiple ecosystems (e.g. Node + Python + Go) may get the wrong primary; we run only one ecosystem’s build/test per invocation.

**Mitigations:**
- Detector uses a fixed **primary priority** (node → go → rust → python → make); behavior is deterministic and documented.
- Single primary per run keeps semantics simple; future work can support “run all detected ecosystems” or per-directory detection if needed.
- `detectEcosystems` returns full `ecosystems[]` so callers can implement custom logic (e.g. run Python if present in addition to Node).

---

## 2. Breaking Node / Make behavior

**Risk:** Existing Node or Makefile projects could regress if ecosystem selection or command building changes.

**Mitigations:**
- Node and Make are **first-class**: when `primary` is not python/go/rust, the existing `detectProject` + `buildCmd` / Make path is used unchanged.
- No change to `ensureDependencies`, lockfile detection, or monorepo logic for Node.
- Existing build.activities tests (Node path) and mention-handler tests remain in place; CI should keep them green.

---

## 3. Plugin errors

**Risk:** Plugin-registered handlers can throw, misbehave, or conflict with built-in commands.

**Mitigations:**
- Handler invocation is wrapped in try/catch in the mention handler; failures call `commandRunService.markFailed` and post a failure comment (same as built-ins).
- Registry is in-process; plugins are code that registers at load time. No arbitrary code execution from config—only from trusted deployments.
- Document plugin contract (name, handler signature, optional meta) and recommend defensive handlers; consider validation or namespacing (e.g. `/plugin/deploy`) in future.

---

## 4. Security

**Risk:** Plugins or multi-language commands could run unsafe shell commands or leak context.

**Mitigations:**
- Build/test commands run in the same process and shell as today (e.g. `execCommand` in build.activities); no new execution surface.
- Plugin handlers receive only `CmdContext` (repo, issueNum, workspacePath, etc.); no arbitrary payload from the comment body beyond what the handler parses.
- Registry does not execute config or remote code; only pre-registered handler functions run. Restrict who can deploy code that registers commands.

---

## 5. DB / persistence

**Risk:** CommandRun stores `command` as a string; plugin command names (e.g. `/deploy`) may not be in the current `CommandType` union, causing type or schema issues.

**Mitigations:**
- SQLite column is text; any string is stored. TypeScript `CommandType` can be extended with `| string` or a dedicated “plugin” type when we add DB support for plugin names (Phase 4).
- Until then, only built-in commands are registered; their names already exist in `CommandType`. No DB migration required for current Phase 3.
- When adding plugin names: extend the type and/or add a small allow-list or “isBuiltIn” flag if needed for analytics or UI.

---

## Summary

| Risk area        | Mitigation summary                                                                 |
|------------------|-------------------------------------------------------------------------------------|
| Polyglot repos   | Deterministic primary; optional future: multi-ecosystem or per-dir runs             |
| Node/Make break  | Unchanged path when primary is node/make; existing tests guard behavior            |
| Plugin errors    | try/catch + markFailed + comment; in-process, trusted handlers only                |
| Security         | Same exec surface as today; handlers get only CmdContext; no remote/code-from-config|
| DB               | Text column accepts any command name; extend CommandType when adding plugin names  |
