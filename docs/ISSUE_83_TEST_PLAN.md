# Issue #83 — Test Plan

Test strategy for multi-language build/test, command factory, and plugin registry.

---

## 1. Unit tests

### Detector (`workspace-ecosystem.detector`)

- **File:** `src/services/__tests__/workspace-ecosystem.detector.test.ts`
- **Scope:** `detectEcosystems(workspacePath)` returns `{ ecosystems, primary }`; supports node, python, go, rust, make; primary priority when multiple manifests exist; path resolution.
- **Run:** `yarn test --run src/services/__tests__/workspace-ecosystem.detector.test.ts`

### Factory (build/test command selection)

- **File:** `src/temporal/activities/__tests__/build.activities.test.ts`
- **Scope:** `runBuildChecksActivity` uses detector and `getCommandsForEcosystem`; Node path (detectProject, build/test scripts), multi-language path (primary python/go/rust), timeout, failure, duplicate skip, check vs tests-full.
- **Run:** `yarn test --run src/temporal/activities/__tests__/build.activities.test.ts`

### Registry (command registry + dispatch)

- **File:** `src/webhook/handlers/__tests__/mention-command.handler.test.ts`
- **Scope:** Mention handler uses `getCommand(parsed.command)` and calls `entry.handler(ctx)`; idempotency, /status, /help, /rerun, error handling; registry is mocked so dispatch contract is asserted.
- **Run:** `yarn test --run src/webhook/handlers/__tests__/mention-command.handler.test.ts`

### Optional: registry API in isolation

- **Idea:** Small unit test for `registerCommand`, `getCommand`, `listCommands`, `hasCommand` (e.g. register a stub handler and assert get/list). Not required for “test plan” completion; add under Phase 4/5 if desired.

---

## 2. Integration tests

### Check-tests / build-and-fix with Python or Go or Rust

- **Goal:** Run check-tests or build-and-fix workflow against a repo that has only Python, or only Go, or only Rust manifests (no Node), and confirm the correct commands run (e.g. `poetry install` + `poetry run pytest`, or `go build`/`go test`, or `cargo build`/`cargo test`).
- **Approach:** Fixture workspaces under `src/temporal/activities/__tests__/fixtures/` (python-only, go-only, rust-only); `runBuildChecksActivity` is called with fixture path; `execCommand` is mocked; tests assert the expected commands are invoked.
- **Location:** `src/temporal/activities/__tests__/build.activities.integration.test.ts`; fixtures in `src/temporal/activities/__tests__/fixtures/{python-only,go-only,rust-only}`.
- **Status:** Implemented (Phase 5). Run: `yarn test --run src/temporal/activities/__tests__/build.activities.integration.test.ts`

---

## 3. Regression tests

### Existing build tests

- **File:** `src/temporal/activities/__tests__/build.activities.test.ts`
- **Requirement:** All existing tests must remain green. They use the current workspace (Node); detector returns `primary: 'node'`, so the existing `detectProject` + npm/yarn build/test path is unchanged. No regression expected; run as part of CI.

### Existing mention tests

- **File:** `src/webhook/handlers/__tests__/mention-command.handler.test.ts`
- **Requirement:** All tests must pass with registry-based dispatch. They mock `getCommand` to return a handler; behavior (idempotency, status, help, rerun, errors) is unchanged. Run as part of CI.

### Commands to run for full regression

```bash
yarn test --run src/services/__tests__/workspace-ecosystem.detector.test.ts
yarn test --run src/temporal/activities/__tests__/build.activities.test.ts
yarn test --run src/webhook/handlers/__tests__/mention-command.handler.test.ts
```

Or run the whole suite: `yarn test --run`

---

## Summary

| Category    | What                              | Where / command                                                                 |
|------------|------------------------------------|----------------------------------------------------------------------------------|
| Unit       | Detector                           | `src/services/__tests__/workspace-ecosystem.detector.test.ts`                    |
| Unit       | Factory (build activities)         | `src/temporal/activities/__tests__/build.activities.test.ts`                     |
| Unit       | Registry (mention dispatch)        | `src/webhook/handlers/__tests__/mention-command.handler.test.ts`                 |
| Integration| Check-tests with Python/Go/Rust    | `src/temporal/activities/__tests__/build.activities.integration.test.ts` (Phase 5) |
| Regression | Build + mention tests             | Same unit test files; keep all passing                                          |
