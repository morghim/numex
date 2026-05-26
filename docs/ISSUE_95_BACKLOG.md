# Issue #95 — Backlog: 10 items (CRITICAL / HIGH / MEDIUM / LOW)

CLI to add skills/rules with optional GitHub source and approval flow.

---

## CRITICAL (2)

| # | Item | Short description |
|---|------|-------------------|
| 1 | **Remote fetch for skills** | Implement fetch from URL or GitHub (owner/repo or owner/repo/path); return raw content + inferred name; apply size limit. |
| 2 | **`skill add <source>` CLI** | Add CLI: fetch → parse → show summary → approve (or --yes/--dry-run) → write to `.opencode/skills`. |

---

## HIGH (3)

| # | Item | Short description |
|---|------|-------------------|
| 3 | **Remote fetch for rules** | Reuse fetch for rules; parse frontmatter for summary (description, etc.). |
| 4 | **`cursur rule add <source>` CLI** | Add CLI with same approval flow; write to `.cursur/rules/<name>.mdc`. |
| 5 | **Shared CLI approval helper** | Preview summary + inquirer confirm; handle non-TTY and --yes / --dry-run. |

---

## MEDIUM (3)

| # | Item | Short description |
|---|------|-------------------|
| 6 | **Unit tests** | Tests for fetch, skill add, and rule add (mocked services and inquirer). |
| 7 | **Integration tests** | Tests for `skill add` and `cursur rule add` with --dry-run and --yes. |
| 8 | **Docs update** | Update CURSUR_USAGE.md and skill docs with `skill add` and `cursur rule add` usage. |

---

## LOW (2)

| # | Item | Short description |
|---|------|-------------------|
| 9 | **Agent-triggered add (optional)** | Document or implement agent running CLI with --yes after approval. |
| 10 | **Size limit and validation** | Enforce size limit and basic validation on fetched content to reduce abuse risk. |

---

*Total: 10 items (2 CRITICAL, 3 HIGH, 3 MEDIUM, 2 LOW).*
