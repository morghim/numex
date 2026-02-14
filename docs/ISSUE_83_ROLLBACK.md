# Issue #83 — Rollback Guide

How to disable multi-language build/test or plugin/registry lookup and revert to pre–Issue #83 behavior.

---

## 1. Disable multi-language build/test (Python / Go / Rust)

Build checks will run only the Node/Make path (same as before Issue #83).

### Option A: Code revert in `build.activities.ts`

1. **Remove** the import of `detectEcosystems` and types from `workspace-ecosystem.detector.js`.
2. **Remove** the function `getCommandsForEcosystem` (and its use of `EcosystemType`, `EcosystemInfo`).
3. In **`runBuildChecksActivity`**:
   - Remove the block that calls `detectEcosystems` and branches on `primary === 'python' || 'go' || 'rust'`.
   - Start the function body with `await ensureDependencies(input.workspacePath);` and then `const project = await detectProject(input.workspacePath);`, and build `commands` only from `project` (current “else” branch logic).
4. **Result:** Only Node (package.json scripts) and Makefile are used for build/test.

### Option B: Feature flag (no code delete)

1. In **`runBuildChecksActivity`**, after `const { primary, ecosystems } = await detectEcosystems(...)`:
   - If `process.env.DISABLE_MULTI_LANGUAGE === '1'` (or a config flag), **skip** the `if (primary === 'python' || primary === 'go' || primary === 'rust')` branch and always use the `else` branch (detectProject + Node/Make commands).
2. **Result:** With the flag set, behavior matches pre–Issue #83; with the flag unset, multi-language remains enabled.

---

## 2. Disable plugin lookup (revert to direct handler dispatch)

Mention handler will dispatch via a hardcoded `switch` on `parsed.command` instead of the registry.

### Option A: Code revert in `mention-command.handler.ts`

1. **Remove** the import of `getCommand` from `command-registry.js` and the side-effect import of `./commands/index.js`.
2. **Re-import** all built-in handlers from `./commands/index.js` (e.g. `handlePlanCommand`, `handleReviewCommand`, …).
3. **Replace** the block that does `const entry = getCommand(parsed.command); … await entry.handler(ctx);` with the original **`switch (parsed.command)`** that calls each handler directly (case '/plan': await handlePlanCommand(...); etc.).
4. **Result:** Only built-in commands; no registry lookup. The registry and `registerBuiltInCommands()` can remain in the codebase but are unused for dispatch.

### Option B: Registry-only built-ins (no plugins)

If the goal is only to *disable third-party plugins* but keep registry-based dispatch:

- Do **not** call `registerCommand` for any plugin; only built-in commands are registered in `commands/index.ts`. There is nothing to “disable” beyond not deploying code that registers additional commands. No rollback needed for the handler.

---

## 3. Full revert (both multi-language and registry)

1. Apply **Section 1, Option A** (remove detector and multi-language path from `build.activities.ts`).
2. Apply **Section 2, Option A** (restore switch and direct handler imports in `mention-command.handler.ts`).
3. **Optional:** Remove or stub `src/webhook/command-registry.ts` and the `registerBuiltInCommands()` call in `commands/index.ts` if you want to drop registry usage entirely.
4. **Optional:** Remove `src/services/workspace-ecosystem.detector.ts` and its tests if you no longer need the detector.

Run the test suite after rollback:

```bash
yarn test --run src/temporal/activities/__tests__/build.activities.test.ts
yarn test --run src/webhook/handlers/__tests__/mention-command.handler.test.ts
```

(Update the mention-handler tests to remove registry mocks and restore mocks of the individual handlers if you reverted to the switch.)

---

## Summary

| What to disable        | Option A (revert) | Option B (flag / no plugins)     |
|------------------------|-------------------|-----------------------------------|
| Multi-language runners | Remove detector + getCommandsForEcosystem; always use detectProject | Env/config flag to skip python/go/rust branch |
| Plugin / registry      | Restore switch + direct handler imports in mention handler          | Don’t register any plugins; keep registry for built-ins only |
