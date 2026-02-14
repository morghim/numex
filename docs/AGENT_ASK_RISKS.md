# Agent Ask (Issue #86) — Risks

Risks for the `agent ask` CLI command and how they are handled.

---

## 1. Agent / Cursor dependency

**Risk:** The command calls `cursorAgentService.spawnAgentAndCollectResponse`, which depends on the Cursor agent binary (`config.agentCmd`) and a valid Cursor/agent environment. If the agent is missing, misconfigured, or unavailable, the command fails at runtime.

**Mitigation / acceptance:** Same as other flows that use the agent (e.g. backlog smart-add, planning workflow). Document in USER_GUIDE that the agent binary must be available. No fallback; failure is explicit (error message and exit 1).

---

## 2. Long timeout

**Risk:** The command uses a 5-minute timeout (`timeout: 300000`). Long or complex questions can hit this limit; the process may exit before the agent finishes.

**Mitigation / acceptance:** 5 minutes is consistent with backlog smart-add. Acceptable for interactive Q&A; if needed, a future change could add `--timeout` or an env override. Not configurable in this iteration.

---

## 3. Optional project (no KB when no project)

**Risk:** When the workspace is not a registered project (e.g. user passes a random path or uses cwd with no project), there is no `projectId` for `buildPromptContext`. KB and learned context are skipped; only codebase context is used.

**Mitigation / acceptance:** By design. The command still runs with codebase-only context. Docs state that KB context is included only when the workspace has a linked project. `--no-kb` allows explicitly disabling KB even when a project exists.

---

## 4. Prompt size (reuse existing limits)

**Risk:** Large codebases or large KB/learned context could produce a very large prompt and hit model or agent limits.

**Mitigation / acceptance:** Reuse existing limits: codebase context is a short summary (same as backlog smart-add); `buildPromptContext` uses `maxContextChars: 4000` (default in prompt-context-builder). No new limits introduced. If issues appear, address in prompt-context-builder or codebase summary logic shared with other features.
