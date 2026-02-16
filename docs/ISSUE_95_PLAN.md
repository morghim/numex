# Issue #95 — Three-phase plan

CLI to add skills/rules from URL or GitHub with approval flow.

---

## Phase 1: Remote fetch + `skill add` / `cursur rule add`

**Goal:** Fetch content from URL or GitHub (owner/repo or owner/repo/path), then add as a skill or rule via CLI.

| Deliverable | Status | Notes |
|-------------|--------|--------|
| Remote fetch for skills (URL + GitHub; size limit; content + inferred name) | ✅ Done | `src/services/remote-fetch.service.ts`: `fetchRemoteContent`, `resolveSourceToUrl`, `inferNameFromUrl`, `inferNameFromContent` |
| `skill add <source>` CLI | ✅ Done | Fetch → parse → preview → confirm (or --yes/--dry-run) → write to `.opencode/skills`; `src/cli/commands/skill.commands.ts` |
| Remote fetch for rules (reuse fetch; parse frontmatter for summary) | ✅ Done | `parseRuleSummaryForPreview` in remote-fetch.service |
| `cursur rule add <source>` CLI | ✅ Done | Same flow → write to `.cursur/rules/<name>.mdc`; `src/cli/commands/cursur.commands.ts` |

---

## Phase 2: Shared approval flow and docs

**Goal:** Single approval UX for both commands; docs so users can run `skill add` and `cursur rule add` safely.

| Deliverable | Status | Notes |
|-------------|--------|--------|
| Shared CLI approval helper | ✅ Done | `src/cli/utils/approval.ts`: `showPreviewSummary`, `confirmApproval` (--yes, --dry-run, non-TTY) |
| Unit tests (fetch, skill add, rule add; mocked services/inquirer) | ✅ Done | remote-fetch.service.test.ts, approval.test.ts, skill.commands.test.ts, cursur.commands.test.ts |
| Integration tests (--dry-run and --yes) | ✅ Done | `src/cli/commands/__tests__/skill-add.integration.test.ts` |
| Docs (CURSUR_USAGE.md and skill docs) | ✅ Done | CURSUR_USAGE.md, docs/README.md, QUICK_REFERENCE.md |

---

## Phase 3: Optional agent integration

**Goal:** Optionally allow an agent to trigger add (e.g. after user approval, agent runs CLI with `--yes`). Explicitly **out of scope** for the initial Issue #95 scope; captured as LOW/optional backlog.

| Deliverable | Status | Notes |
|-------------|--------|--------|
| Document or implement agent-triggered add | ✅ Documented | CURSUR_USAGE.md § "Scripts and agent-triggered add": scripts/CI use `--yes`; agent can run CLI with `--yes` after user approval outside CLI. |
| Size limit and validation | ✅ Done | 512 KB limit in `remote-fetch.service.ts`; basic validation: empty or whitespace-only content is rejected (throws before write). See ISSUE_95_RISKS.md. |

---

*Phases 1 and 2 are complete. Phase 3: agent-triggered add is documented; size limit and basic validation are implemented.*
