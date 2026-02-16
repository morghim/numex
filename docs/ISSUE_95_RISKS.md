# Issue #95 — Risks and Mitigations

Risks for the “add skill/rule from URL or GitHub” feature (CLI + approval flow), with mitigations.

---

## 1. Rate limits

| Risk | GitHub raw URLs and arbitrary HTTP URLs can be rate-limited (e.g. unauthenticated GitHub requests). Heavy or scripted use may hit limits. |
| **Mitigation** | • Document that high-volume use may hit provider limits; use `--yes` in scripts sparingly.<br>• Fetch is one-shot per command (no polling).<br>• Optional future: support `GITHUB_TOKEN` for raw fetches to raise limits. |

---

## 2. Malicious or excessively large content

| Risk | Fetched content could be malicious (e.g. misleading instructions) or very large, causing memory/disk or abuse. |
| **Mitigation** | • **Size limit:** `remote-fetch.service.ts` enforces a default **512 KB** cap (`DEFAULT_MAX_BYTES`); configurable via `maxBytes`. Content-length and actual body are both checked.<br>• Content is written as plain markdown (no execution).<br>• **Preview-before-write:** User sees summary and must approve (or use `--yes` knowingly).<br>• Optional future: basic validation (e.g. max lines, allowed chars) or virus scanning for high-security environments. |

---

## 3. Non-TTY (non-interactive terminal)

| Risk | In CI/scripts, stdin/stdout may not be a TTY; inquirer would block or fail, and user may not know to pass `--yes`. |
| **Mitigation** | • **Handled in `approval.ts`:** If not TTY and `yes` is not set, we do **not** prompt; we print a warning: *"Non-interactive terminal; use --yes to add without prompting."* and return `false` (no write).<br>• Docs (e.g. CURSUR_USAGE.md) state that non-interactive use should pass `--yes` for add commands. |

---

## 4. Naming conflicts

| Risk | Adding a skill/rule whose inferred name already exists overwrites the existing file without warning. |
| **Mitigation** | • Current behavior: overwrite is explicit (user approves the written path). Preview shows the target name.<br>• Optional future: check for existing file and prompt “Overwrite?” or require `--force`; or write to a unique name (e.g. `name-1.md`). |

---

## 5. Scope creep

| Risk | Feature could expand to agent-triggered add, multiple sources, or complex workflows and delay shipping or complicate maintenance. |
| **Mitigation** | • Scope is fixed for Issue #95: CLI-only `skill add` and `cursur rule add` with URL/GitHub + approval flow.<br>• Agent-triggered add is explicitly **optional** (backlog LOW).<br>• No DB/schema changes; rollback is “remove command registration.”<br>• Backlog (ISSUE_95_BACKLOG.md) and this doc keep risks and future work visible. |

---

*Summary: rate limits (document + optional token); malicious/large content (512 KB cap + preview); non-TTY (no prompt + clear message + --yes); naming (preview + optional overwrite/force); scope creep (fixed scope + optional agent work + simple rollback).*
