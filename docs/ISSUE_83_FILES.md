# Issue #83 — Files to Inspect

Reference table for multi-language build/test, command factory, and plugin registry work.

| File | Role for Issue #83 |
|------|--------------------|
| **`src/temporal/activities/build.activities.ts`** | Build/test execution: uses `detectEcosystems`, `getCommandsForEcosystem`; runs Node/Python/Go/Rust/Make commands. Entry point for multi-language runners. |
| **`src/services/codebase-analysis.service.ts`** | Codebase analysis and `primaryLanguage`; can align with ecosystem detector for consistency (optional). |
| **`src/services/command-run.service.ts`** | Idempotency and tracking for comment-triggered commands; `buildCommandKey`, `start`, `getByKey`, `markDone`, `markFailed`. Used by mention handler for all commands (including plugins). |
| **`src/database/repositories/command-run.repository.ts`** | Persistence for command runs; `CommandType` union. Future: extend for plugin command names. |
| **`src/webhook/handlers/mention-command.handler.ts`** | Dispatcher: parses comment, checks idempotency, starts run, dispatches via `getCommand(parsed.command)` → `entry.handler(ctx)`. |
| **`src/webhook/utils/webhook.helpers.ts`** | `parseMentionCommand`, `formatHelp`, `formatAlreadyProcessed`, `formatProcessing`, `formatStatus`. Future: plugin-aware parsing/help. |
| **`src/webhook/webhook.types.ts`** | `MentionCommand`, `ParsedCommand`, `MentionCommandPayload`. Future: optional extension for plugin command types. |
| **Check-tests / build-and-fix workflows** | `src/webhook/handlers/commands/check-tests.command.ts`, `src/webhook/handlers/commands/build-and-fix.command.ts`, `src/temporal/workflows/check-tests.workflow.ts`, `src/temporal/workflows/build-and-fix.workflow.ts` — invoke build activities; benefit from multi-language support. |
| **`src/container.ts`** | Service container; add any new singletons (e.g. registry access) here if needed. |

Related files already added for Issue #83:

- **`src/services/workspace-ecosystem.detector.ts`** — `detectEcosystems(workspacePath)` (Phase 1).
- **`src/webhook/command-registry.ts`** — `registerCommand`, `getCommand`, `listCommands` (Phase 3).
