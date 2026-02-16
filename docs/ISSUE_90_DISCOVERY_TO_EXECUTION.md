# Issue #90: Discovery-to-Execution Epic

Epic: **Discussion → Q&A (agent) → Plan → Validate → Create issues/tasks → Execute**.

This doc captures design decisions and **unchanged** areas for the epic.

---

## Current state (baseline)

**Issue-opened flow:** `/plan` → `planningWorkflow` → internal todos only.

- No discussion phase (no Q&A in issue comments before planning).
- No plan validation step (no approval/rejection or timeout before create-issues).
- No GitHub issues created from the plan (only internal/MCP todos from the planning workflow).

The epic adds: discussion + trigger → validation → create-issues-from-plan, while keeping the existing `/plan` path unchanged so disabling new features restores this baseline.

---

## User access: CLI and Webhook

Users can start the discovery-to-execution flow (discussion → plan → validate → create issues → execute) from two entry points:

| Entry point | How | Reference |
|-------------|-----|-----------|
| **Webhook** | Comment on a GitHub issue: `@numrh-saas /proceed-to-plan` (after optional Q&A). Same planning workflow as `/plan`; validation and create-issues apply when enabled. | [WEBHOOK_COMMANDS.md](WEBHOOK_COMMANDS.md) — `/proceed-to-plan` |
| **CLI** | Run from terminal: `npm run cli workflow discovery --repo <owner/repo> --issue <number>` (optional `--workspace <path>`). Same flow as webhook: creates/finds task, starts planning workflow; validation and create-issues when implemented. | `src/cli/commands/workflow.commands.ts` — `workflow discovery` |

Both paths use the same planning workflow and (when enabled) validation and create-issues-from-plan; only the trigger differs (comment vs CLI).

---

## Discussion phase and “proceed to planning” trigger

- **Discussion phase:** When `ENABLE_DISCUSSION_QA` is not `false`, non-command issue comments are routed to `handleIssueComment` (Q&A agent). Users can ask questions in the issue and get agent replies until they are ready to plan. Set `ENABLE_DISCUSSION_QA=false` to ignore non-command comments (mention-command only mode).
- **“Proceed to planning” trigger:** Comment `@numrh-saas /proceed-to-plan` runs the same planning workflow as `/plan`. Use it when discussion is done and you want to generate the plan. See [WEBHOOK_COMMANDS.md](WEBHOOK_COMMANDS.md).
- **Optional issue label:** Set `PROCEED_TO_PLAN_LABEL` (e.g. `ready-for-planning`) to add that label to the issue when `/proceed-to-plan` is used. Omit to skip.

---

## Design decisions — unchanged

The following remain as previously decided; no design change.

| Area | Decision (unchanged) |
|------|----------------------|
| **Discussion vs planning** | Use a clear trigger (e.g. `/proceed-to-plan`) and optional label/state to separate discussion from planning. No change to this split. |
| **Validation blocking** | Timeout or “skip validation” and store result + timestamp (see `PLAN_VALIDATION_TIMEOUT_MS`, `PLAN_VALIDATION_SKIP_IF_TIMEOUT`, `plan_validations` table). Implemented; approach unchanged. |
| **Duplicates** | Idempotency for issue creation (e.g. by title/label or parent link). No change. |
| **Scope creep** | Build in order: discussion + trigger → validation → create issues → orchestration. No change. |
| **Q&A cost** | Discussion-phase Q&A cost accepted as-is or mitigated via config (e.g. optional agent, limits). No change. |
| **Backlog API** | Use existing backlog service; create sub-issues with non-existing `issueNumber` (e.g. 0) + title/body. No change. |

---

## Related docs

- [PLAN_VALIDATION.md](PLAN_VALIDATION.md) — plan validation activity, timeout/skip, storage
- [WEBHOOK_COMMANDS.md](WEBHOOK_COMMANDS.md) — `/plan`, `/proceed-to-plan`, other commands
