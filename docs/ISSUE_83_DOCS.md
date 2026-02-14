# Issue #83 — Plugin Commands & Ecosystem Selection

User-facing documentation for the command registry (plugin commands) and multi-language build/test (ecosystem selection). For rollback procedures, see [ISSUE_83_ROLLBACK.md](./ISSUE_83_ROLLBACK.md).

---

## 1. How to add a plugin command

Commands are registered in the **command registry** and dispatched by the mention handler. Built-in and plugin commands use the same pipeline (idempotency, comment replies, CommandRun tracking).

### Contract

- **Name:** Slash command (e.g. `/my-command`). Must be unique.
- **Handler:** `(ctx: CmdContext) => Promise<void>`. Receives repo, issueNum, workspacePath, isPR, commandKey, comment, issue, and command.
- **Meta (optional):** `description`, `worksOn` — used by `/help` and parsing.

### Steps

1. **Implement a handler** that accepts `CmdContext`:

   ```ts
   import type { CmdContext } from './handlers/commands/types.js';

   export async function handleMyCommand(ctx: CmdContext): Promise<void> {
     const { repo, issueNum, workspacePath, commandKey } = ctx;
     // Use container.github, container.commandRunService, etc.
     // Post comments, start workflows, mark done/failed via commandRunService.
   }
   ```

2. **Register the command** (e.g. at app startup or in a plugin loader):

   ```ts
   import { registerCommand } from '../command-registry.js';
   import { handleMyCommand } from './my-command.handler.js';

   registerCommand('/my-command', handleMyCommand, {
     description: 'Short description for /help',
     worksOn: 'Issue, PR',
   });
   ```

3. **Ensure registration runs before the first mention.** Built-in commands are registered in `src/webhook/handlers/commands/index.ts` via `registerBuiltInCommands()`. Plugins should register in the same way (e.g. by importing a plugin module that calls `registerCommand`).

After registration, the command is **parsed** from comments (via `parseMentionCommand`, which uses `listCommands()`), shown in **/help** (via `formatHelp()`), and **dispatched** by the mention handler via `getCommand(parsed.command)`. CommandRun/DB stores the command name (including plugin names) for idempotency.

### Files

- Registry API: `src/webhook/command-registry.ts` (`registerCommand`, `getCommand`, `listCommands`, `hasCommand`)
- Context type: `src/webhook/handlers/commands/types.ts` (`CmdContext`)
- Built-in registration: `src/webhook/handlers/commands/index.ts`
- Parsing/help: `src/webhook/utils/webhook.helpers.ts` (`parseMentionCommand`, `formatHelp`)

---

## 2. How ecosystem selection works

Build/test commands for `/check`, `/tests`, and `/build-and-fix` are chosen from the **workspace ecosystem** detected at the repo root.

### Detection

- **Service:** `src/services/workspace-ecosystem.detector.ts`
- **API:** `detectEcosystems(workspacePath)` → `{ ecosystems, primary }`
- **Manifests:** The detector looks for:
  - `package.json` → Node
  - `pyproject.toml` → Python (poetry)
  - `requirements.txt` / `requirements-dev.txt` → Python (pip)
  - `Pipfile` → Python (pipenv)
  - `go.mod` → Go
  - `Cargo.toml` → Rust
  - `Makefile` → Make
- **Primary:** One ecosystem is chosen as “primary” for build/test. Priority order: **node → go → rust → python → make**. The first detected type in this order wins (e.g. if both `package.json` and `go.mod` exist, primary is `node`).

### Build/test commands by primary

| Primary | Typical commands (check) | With tests (tests-default / tests-full) |
|--------|---------------------------|----------------------------------------|
| **node** | `yarn build` / `pnpm build` / `npm run build` (from package.json scripts) | `yarn test` / etc. |
| **python** | `poetry install` or `pip install -r requirements.txt` (and optionally pytest in test modes) | `poetry run pytest` or `python -m pytest` |
| **go** | `go build ./...` | `go test ./...` |
| **rust** | `cargo build` | `cargo test` |
| **make** | `make build` | `make test` |

- **Node:** Package manager (yarn/pnpm/npm) is inferred from lock files; scripts are read from `package.json`. If no `build` script exists, typecheck or similar may be used; if none, build step is skipped.
- **Python:** Tool (poetry/pipenv/pip) is inferred from which manifest exists. Install + optional pytest.
- **Go / Rust:** Fixed commands as above.

### Where it’s used

- **Activity:** `src/temporal/activities/build.activities.ts` — `runBuildChecksActivity` calls `detectEcosystems(workspacePath)` and, when primary is python/go/rust, uses `getCommandsForEcosystem(primary, mode, ecosystems)`; otherwise uses the existing Node/Make path (`detectProject` + package.json scripts or Makefile).
- **Workflows:** Check-tests and build-and-fix workflows call this activity, so they automatically use the selected ecosystem.

### Rollback

To disable multi-language and use only Node/Make again, see [ISSUE_83_ROLLBACK.md](./ISSUE_83_ROLLBACK.md#1-disable-multi-language-buildtest-python--go--rust).

---

## 3. Rollback

For disabling multi-language build/test or reverting to a switch-based mention handler, see **[ISSUE_83_ROLLBACK.md](./ISSUE_83_ROLLBACK.md)**.
