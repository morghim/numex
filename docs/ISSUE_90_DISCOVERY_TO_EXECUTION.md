# Issue #90: Discovery-to-Execution Epic

Epic: **Discussion → Q&A (agent) → Plan → Validate → Create issues/tasks → Execute**.

This doc captures design decisions and **unchanged** areas for the epic.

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
