# Issue #95 — Test Plan

Test plan for `skill add` and `cursur rule add` (URL/GitHub source + approval flow): unit, integration, and manual.

---

## 1. Unit tests

**Goal:** Test logic in isolation with mocked fetch and inquirer; no network, no interactive prompts.

| Area | What to test | How (mocks) | Status / location |
|------|----------------|-------------|-------------------|
| **Remote fetch** | `resolveSourceToUrl`, `inferNameFromUrl`, `inferNameFromContent`, `parseRuleSummaryForPreview` | No fetch needed for URL/name/summary helpers | ✅ `src/services/__tests__/remote-fetch.service.test.ts` |
| **Remote fetch (fetchRemoteContent)** | Success path, 404, size over limit | Mock `node-fetch` (or inject fetch) to return fixed response / arrayBuffer | Optional: add in same file with `vi.mock('node-fetch')` |
| **Approval helper** | `confirmApproval` with `yes`, `dryRun`, non-TTY, TTY prompt | Mock `process.stdin.isTTY` / `process.stdout.isTTY`; mock `inquirer.prompt` to return fixed answer | ✅ `src/cli/utils/__tests__/approval.test.ts` |
| **Skill add flow** | Command calls fetch → parse → show → confirm → write | Mock `skillService`, `fetchRemoteContent`, `showPreviewSummary`, `confirmApproval`; assert call order and args | Optional: extend `cursur.commands.test.ts`-style tests for skill.commands |
| **Rule add flow** | Same for cursur rule add | Mock `cursurService`, `fetchRemoteContent`, approval helpers | Optional: extend `src/cli/commands/__tests__/cursur.commands.test.ts` |

**Commands:**
- `npm run test` or `npm run test:run`
- Focus: `npx vitest run src/services/__tests__/remote-fetch.service.test.ts`

**Note:** No Octokit in current implementation (raw URLs only); if Octokit is added later, mock `@octokit/rest` or equivalent for unit tests.

---

## 2. Integration tests

**Goal:** Run CLI against real public URL or known-good GitHub raw URL; verify --dry-run and --yes behavior without interactive prompt.

| Scenario | Command example | Expected |
|----------|------------------|----------|
| **skill add --dry-run** (public URL) | `npx tsx src/cli/index.ts skill add https://raw.githubusercontent.com/node-fetch/node-fetch/main/README.md --dry-run --workspace /tmp/issue95-test` | Exit 0; preview printed; "Dry run: no files will be written."; no file created under `/tmp/issue95-test/.opencode/skills/`. |
| **skill add --yes** (public URL) | Same URL with `--yes` and a temp workspace | Exit 0; file created in `.opencode/skills/<name>.md`; content matches fetched body. |
| **cursur rule add --dry-run** | `npx tsx src/cli/index.ts cursur rule add <public-rule-URL> --dry-run --workspace /tmp/issue95-test` | Exit 0; preview; dry-run message; no `.cursur/rules/*.mdc` created. |
| **cursur rule add --yes** | Same with `--yes` | Exit 0; `.cursur/rules/<name>.mdc` created. |
| **Invalid URL / 404** | `skill add https://example.com/nonexistent.md --yes` | Non-zero exit; error message about fetch failure. |
| **Size over limit** | Use a URL that returns >512 KB (or mock server) | Non-zero exit; error about content too large. |

**Commands:**
- `npx tsx src/cli/index.ts skill add <url> --dry-run`
- `npx tsx src/cli/index.ts skill add <url> --yes --workspace /tmp/issue95-int`
- Same for `cursur rule add`.

**Automated:** `src/cli/commands/__tests__/skill-add.integration.test.ts` runs `skill add <url> --dry-run` and `cursur rule add <url> --dry-run` via subprocess and asserts stdout contains "Dry run" and preview (requires network for fetch).

---

## 3. Manual tests

**Goal:** Confirm interactive and non-TTY behavior by hand.

| Scenario | Steps | Expected |
|----------|--------|----------|
| **Interactive (TTY)** | Run `npx tsx src/cli/index.ts skill add <url>` (no --yes, no --dry-run) in a real terminal | Preview shown; inquirer "Add this skill to the workspace? (y/N)"; Yes → file written; No → "Skipped.", no file. |
| **Interactive rule add** | Same for `cursur rule add <url>` | Same flow; rule written to `.cursur/rules/<name>.mdc` on confirm. |
| **Non-TTY** | Run same command with stdin/stdout not a TTY (e.g. `echo n \| npx tsx src/cli/index.ts skill add <url>` or run from CI without --yes) | No inquirer prompt; message "Non-interactive terminal; use --yes to add without prompting."; exit without writing. |
| **--yes in script** | Run `skill add <url> --yes --workspace /tmp/manual-test` in a script or non-TTY | No prompt; file created. |

**Commands:**
- Interactive: `npx tsx src/cli/index.ts skill add https://raw.githubusercontent.com/node-fetch/node-fetch/main/README.md`
- Non-TTY: `echo n | npx tsx src/cli/index.ts skill add https://raw.githubusercontent.com/node-fetch/node-fetch/main/README.md` (expect no write and warning).

---

## Summary

| Layer | Scope | Mocking | Run with |
|-------|--------|---------|----------|
| **Unit** | URL resolution, name inference, rule summary; optional: fetch, inquirer, command flow | fetch, inquirer, TTY | `npm run test` / vitest |
| **Integration** | CLI with real URL; --dry-run and --yes | None (public URL) | `npx tsx src/cli/index.ts skill add <url> --dry-run` etc. |
| **Manual** | Interactive confirm; non-TTY warning; --yes in script | None | Real terminal and piped/CI-style run |
