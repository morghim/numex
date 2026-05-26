# Deep Refactoring Analysis: Reduce Complexity, Factory Pattern & DRY

This document summarizes a codebase analysis and concrete refactoring steps using **factory pattern** and **DRY** to lower complexity and align with best practices.

---

## 1. Current Complexity & Duplication Summary

### 1.1 Command handlers (webhook/handlers/commands/)

| Issue | Where | Impact |
|-------|--------|--------|
| **Repeated boilerplate** | Every command file | Each handler: `container.github`, `container.commandRunService`, then `postComment(..., '...\n\n<!-- numrh-saas:command-run -->')` and `markDone(workspacePath, commandKey, { url, json })`. |
| **Giant switch** | `mention-command.handler.ts` | One large `switch (parsed.command)` with 20+ cases; adding a command requires editing this file. |
| **No registry** | Commands | Dispatcher is manual; automation already uses `GitHubEventAutomationRegistry` for event types. |
| **Missing markDone** | `review.command.ts`, `validate-implementation.command.ts` | After starting workflow they never call `markDone`, so command-run stays "processing". Inconsistent and hides real status. |

### 1.2 Temporal workflow start

The same sequence appears in **many** places:

- `createTemporalClient()` + `getTemporalConfig()` (or timeout config)
- Build `workflowId`
- `temporalClient.workflow.start(workflow, { taskQueue, workflowId, args })`

**Files repeating this:**  
`plan.command.ts`, `validate-implementation.command.ts`, `review.command.ts`, `lint.command.ts`, `fix-pr.command.ts`, `check-tests.command.ts`, `build-and-fix.command.ts`, `workflow.handler.ts`, plus CLI and API routes.

### 1.3 PR “linked issue” resolution

Same logic in **multiple** command handlers:

- `gh pr view <prNumber> --repo <repo> --json body,title,...`
- Parse body with regex: `(?:fixes|closes|resolves|issue)\s*#(\d+)`
- Optionally `gh issue view <linkedIssue> --repo <repo> --json ...`

**Used in:** `fix.command.ts`, `implement.command.ts`, `continue.command.ts`, `refactor.command.ts`, `commit-push.command.ts`, `agent-nl.command.ts`. Regex and field names differ slightly (e.g. `pull-request.handler.ts` uses a different pattern).

### 1.4 Comment body format

Every handler that posts a result appends:

```text
\n\n<!-- numrh-saas:command-run -->
```

This string is copy-pasted in 30+ places. Changing the footer would require touching all of them.

### 1.5 Repositories

- **BaseRepository** exists (`database/repositories/base/BaseRepository.ts`) and is used in tests.
- **CommandRunRepository** does **not** extend it; it uses `DatabaseManager`/`DbInstance` directly and implements its own `mapRow`, `create`, `updateStatusByKey`. So the codebase has two styles: base-class repos vs ad-hoc repos.

---

## 2. Refactoring Plan: Factory Pattern + DRY

### 2.1 Command Handler Registry (Factory / Strategy)

**Goal:** Replace the big `switch` with a **registry** so each command is registered once and the dispatcher just looks up by command name. Same idea as `GitHubEventAutomationRegistry`.

**Add:**

- **`CommandHandlerRegistry`**  
  - `register(command: CommandType, handler: (ctx: CmdContext) => Promise<void>)`  
  - `getHandler(command: CommandType)`  
  - `hasHandler(command: CommandType)`  
  - `handle(command: CommandType, ctx: CmdContext): Promise<void>` (optional: calls handler or throws if missing)

- **Registration module** (e.g. `commands/registry.ts` or inside `commands/index.ts`):  
  - Import all handlers.  
  - Register each command (e.g. `/plan` → handlePlanCommand, `/proceed-to-plan` → handlePlanCommand, etc.).  
  - Export the single registry instance.

**In `mention-command.handler.ts`:**

- Replace the `switch` with:
  - Resolve “logical” command for idempotency if needed (e.g. `/proceed-to-plan` → `/plan`).
  - `registry.getHandler(parsed.command)`; if missing, log “Unknown command” and return.
  - `await registry.handle(parsed.command, ctx)`.

**Benefits:**

- Adding a new command = add handler + one `registry.register()` call; no change to the big switch.
- Single place to see all command → handler mappings.
- Easy to test: register a mock handler and assert it’s called.
- Aligns with existing automation pattern (event type → handler).

**What you use:** A **Registry** acting as a **factory** that returns the right handler for a given command (and optionally a **Strategy**-style execution).

---

### 2.2 DRY: Comment footer

**Add** in `webhook/utils/webhook.helpers.ts` (or a small `comment-format.ts`):

```ts
const COMMAND_RUN_FOOTER = '\n\n<!-- numrh-saas:command-run -->';

export function commandRunComment(body: string): string {
  return body.trimEnd().endsWith(COMMAND_RUN_FOOTER.trim())
    ? body
    : body.trimEnd() + COMMAND_RUN_FOOTER;
}
```

**Refactor:** All `postComment(repo, issueNum, \`...\${COMMAND_RUN_FOOTER}\`)` (or equivalent) to use `commandRunComment(...)`. Then only this helper needs to change if the footer format changes.

---

### 2.3 DRY: Temporal workflow starter

**Add** a small helper (e.g. `temporal/start-workflow.ts` or under `config/`):

```ts
// Pseudo-signature; adapt to your Workflow type
export async function startTemporalWorkflow<TArgs extends unknown[]>(options: {
  workflow: WorkflowFunc<TArgs>;
  workflowId: string;
  taskQueue: string;
  args: TArgs;
}): Promise<void> {
  const client = await createTemporalClient();
  const cfg = getTemporalConfig();
  await client.workflow.start(options.workflow, {
    taskQueue: options.taskQueue ?? cfg.taskQueue,
    workflowId: options.workflowId,
    args: options.args,
  });
}
```

**Optional:** Add a tiny **workflow-id factory** so IDs are consistent:

```ts
export function workflowId(prefix: string, ...parts: (string | number)[]): string {
  return [prefix, ...parts, Date.now()].join('-');
}
```

Then each command that starts a workflow:

- Builds `workflowId` via this helper (or inline once).
- Calls `startTemporalWorkflow({ workflow, workflowId, taskQueue: cfg.taskQueue, args })`.

You keep a **single place** for “create client + get config + start”; callers only pass workflow, id, and args. This is a small “workflow starter” abstraction rather than a full factory, but it removes repeated blocks.

---

### 2.4 DRY: PR linked-issue resolution

**Add** in `webhook/utils/` (e.g. `pr-linked-issue.ts`):

- `getLinkedIssueNumberFromPRBody(prBody: string): number | null`  
  - Single regex: e.g. `(?:fixes|closes|resolves|issue)\s*#(\d+)` (align with one canonical form).
- `getPRAndLinkedIssue(repo: string, prNumber: number): Promise<{ pr: { body, title, ... }, linkedIssueNumber: number | null, linkedIssue?: { title, body, ... } }>`  
  - Uses `execCommand('gh pr view ...')`, then optionally `gh issue view` if linked issue exists.  
  - Returns normalized shape so commands don’t re-implement `gh pr view` + parse + `gh issue view`.

**Refactor:** fix, implement, continue, refactor, commit-push, agent-nl (and any other that does “PR + linked issue”) to call this helper and then only handle the “no linked issue” vs “has linked issue” cases. One implementation for regex and CLI calls.

---

### 2.5 Command “runner” wrapper (optional DRY for postComment + markDone/markFailed)

Handlers often do:

1. Post a comment.
2. Call `markDone(workspacePath, commandKey, { url, json })` or `markFailed(...)`.

You can introduce a small **runner** that takes “comment body” and “result” and does both, so handlers don’t repeat the same two calls:

```ts
// e.g. in command-runner.ts or inside CommandRunService
async function reportAndMarkDone(
  ctx: { repo; issueNum; workspacePath; commandKey },
  commentBody: string,
  result: { url: string | null; json: Record<string, unknown> }
): Promise<void> {
  await githubService.postComment(ctx.repo, ctx.issueNum, commandRunComment(commentBody));
  await commandRunService.markDone(ctx.workspacePath, ctx.commandKey, result);
}
```

Use this in handlers that always do “post one comment + markDone”. Handlers that post multiple comments or have complex flows can keep calling `postComment` and `markDone` directly. This reduces duplication without forcing a single style for every edge case.

---

### 2.6 Fix missing markDone (best practice)

- **`review.command.ts`:** After `workflow.start` and `postComment`, add:
  - `await commandRunService.markDone(workspacePath, commandKey, { url: null, json: { kind: 'review', workflowId } });`
- **`validate-implementation.command.ts`:** Similarly add `markDone` after posting the “Validate implementation started” comment (e.g. `json: { kind: 'validate-implementation', workflowId }`).

This makes command-run status consistent and avoids “stuck in processing” for these two commands.

---

### 2.7 Repository consistency (optional)

- Either:
  - **Option A:** Migrate `CommandRunRepository` to extend `BaseRepository<CommandRun, string>` and use its `create`, `findBy`, etc., and map `CommandRun` fields to/from the existing table (same schema). Then you get one pattern for all repos.
- Or **Option B:** Keep `CommandRunRepository` as-is but document that “simple CRUD” repos use `BaseRepository` and “special idempotency/tracking” repos may stay custom.

If you want maximum consistency and less custom SQL, Option A is the best practice; otherwise Option B is acceptable if the team prefers it.

---

## 3. What You Will Use (Summary)

| Technique | Use |
|----------|-----|
| **Factory / Registry** | **CommandHandlerRegistry**: map command string → handler; dispatch by lookup instead of switch. |
| **DRY** | **Comment footer**: `commandRunComment(body)`. |
| **DRY** | **Temporal starter**: `startTemporalWorkflow({ workflow, workflowId, taskQueue, args })` (+ optional `workflowId()` helper). |
| **DRY** | **PR linked issue**: `getPRAndLinkedIssue(repo, prNumber)` and `getLinkedIssueNumberFromPRBody(prBody)`. |
| **DRY** | **Optional** runner: `reportAndMarkDone(ctx, commentBody, result)` for “post + markDone” flows. |
| **Best practice** | Add `markDone` in `review.command.ts` and `validate-implementation.command.ts`. |
| **Best practice** | Optional: unify repositories on `BaseRepository` or document the two styles. |

---

## 4. Suggested order of implementation

1. **Comment footer** – add `commandRunComment` and replace usages (low risk, high DRY gain).
2. **PR linked-issue helper** – add helper and refactor the 5–6 commands that use it (clear DRY win).
3. **CommandHandlerRegistry** – add registry, registration module, and replace switch in `mention-command.handler.ts` (reduces complexity and makes new commands trivial to add).
4. **Temporal workflow starter** – add `startTemporalWorkflow` (and optional `workflowId`), then refactor command handlers and optionally CLI/API that repeat the same block.
5. **Fix missing markDone** – in `review.command.ts` and `validate-implementation.command.ts`.
6. **Optional:** Command runner `reportAndMarkDone` where it simplifies handlers.
7. **Optional:** CommandRunRepository on BaseRepository or documentation of repository patterns.

This order keeps each step small and testable, and the registry + DRY helpers give you a clear path to less complexity and consistent best practices.
