# Documentation Audit / تدقيق التوثيق

Summary of a deep check for missing or unclear documentation on features and how to use the platform.

---

## Scope

- **User-facing docs:** README, docs/README (index), QUICK_REFERENCE, USER_GUIDE, WEBHOOK_COMMANDS.
- **Features checked:** Webhook (mention) commands, CLI commands, REST API, workflows, learning loop, validation.

---

## Gaps Found and Fixed

### 1. Webhook commands missing from main references

**Issue:** Four webhook commands were implemented and present in `/help` but not listed in the main tables or detailed sections:

- `/fix-pr` — Fix issues in the pull request (PR only).
- `/validate-implementation` — Check if implementation covers issue requirements; stores result for `/fix-validate`.
- `/fix-validate` — Fix gaps from last `/validate-implementation` (run validate first).
- `/help` and `/status` — Help and recent command history.

**Change:**

- **[WEBHOOK_COMMANDS.md](WEBHOOK_COMMANDS.md):** Added these to the Quick Reference Table and added detailed sections for `/fix-pr`, `/validate-implementation`, `/fix-validate`, and a short note for `/help` and `/status`.
- **[QUICK_REFERENCE.md](QUICK_REFERENCE.md):** Added the same commands to the GitHub mention commands table.

### 2. CLI subcommands not documented

**Issue:** Several CLI subcommands existed in code but were not listed in QUICK_REFERENCE or only briefly in README:

- **Agent:** `ask`, `todos`, `check-mcp`, `create`, `complex-workflow` (alias `cw`), `add-default`.
- **Project:** `remove`, `status`, `configure-github`, `automation show`.
- **Task:** `analyze`, `start-backlog`.
- **Workflow:** `retry`, `discovery`, `discuss`, `create-issues-from-plan`, `scheduler:start`, `scheduler:stop`.
- **Status:** `agents`, `sessions`, `tasks`, `pr`, `all`.
- **Session:** `new`, `get`.
- **Workspace:** `list`, `info`, `create`, `cleanup`.
- **Backlog:** `epic`, `smart-add`, `list`, `move`, `add-multiple`.
- **Backlog-processor:** `start`, `status`.
- **Skill:** `create`, `apply`.

**Change:**

- **[QUICK_REFERENCE.md](QUICK_REFERENCE.md):** Documented all of the above in the appropriate sections (Agent Management, Project, Task, Monitoring/Workflow, and new subsections: Status/Session/Workspace, Backlog & Backlog Processor, Skill create & apply).
- **[README.md](../README.md):** Clarified that the full command set (including these) is in QUICK_REFERENCE.

### 3. Implementation doc links

**Issue:** docs/README linked to `../IMPLEMENTATION_STATUS.md`, `../IMPLEMENTATION_COMPLETE.md`, and `../CODEBASE_ANALYSIS.md` (project root). Those files exist only under `docs/archive/`.

**Change:**

- **[docs/README.md](README.md):** Updated links to `archive/IMPLEMENTATION_STATUS.md`, `archive/IMPLEMENTATION_COMPLETE.md`, and `archive/CODEBASE_ANALYSIS.md`.

---

## What Was Already Well Covered

- **USER_GUIDE.md** — Blueprint v2, memory, decision policy, model routing, project/task/agent, GitHub, learning loop, metrics, KB, workflows, troubleshooting.
- **WEBHOOK_COMMANDS.md** — Detailed reference for `/fix`, `/implement`, `/review`, `/plan`, `/build-and-fix`, discovery-to-execution, etc.; only the four commands above were missing.
- **QUICK_REFERENCE.md** — Setup, daily ops, project, agent, skills, learning, KB, metrics, monitoring, env vars, task states, agent types, KB types, REST (learning + KPI), troubleshooting.
- **LEARNING_LOOP_GUIDE.md**, **PR_REVIEW_GUIDE.md**, **BUILD_AND_FIX_GUIDE.md**, **CURSUR_USAGE.md**, **HOW_TO_USE_DISCOVERY_TO_EXECUTION.md** — Present and referenced.
- **ARCHITECTURE.md**, **DEVELOPER_GUIDE.md**, **API_REFERENCE.md** — Present; API_REFERENCE focuses on services; HTTP route list is in QUICK_REFERENCE (learning + KPI).
- **Validation:** PLAN_VALIDATION.md, VALIDATE_IMPLEMENTATION_CONTEXT.md, VALIDATE_IMPLEMENTATION_RESULT_JSON.md — Present; WEBHOOK_COMMANDS now links validate/fix-validate to them.

---

## Recommendations

1. **REST API:** Consider a short section or doc that lists all HTTP routes (project, agent, workflow, backlog, auth, settings, cursur, kpi, learning) in one place; API_REFERENCE currently focuses on service APIs.
2. **USER_GUIDE:** Consider adding a “Webhook command list” subsection that points to WEBHOOK_COMMANDS (and now includes /fix-pr, /validate-implementation, /fix-validate) for a single place to see all mention commands.
3. **New features:** When adding new webhook or CLI commands, add them to WEBHOOK_COMMANDS (table + detail) or QUICK_REFERENCE as part of the change.

---

*Audit date: February 2026*
