# Issue #95 — Files to Inspect

Reference tables for skill CLI, skill service, cursur CLI/service, remote fetch, CLI utils, config, docs, and tests (add-from-URL / approval flow).

---

## Skill CLI

| File | Purpose |
|------|---------|
| `src/cli/commands/skill.commands.ts` | Skill commands: `list`, `show`, `create`, **`add <source>`**, `apply`. Registers with program as `skill` / `sk`. |
| `src/cli/index.ts` | Registers `registerSkillCommands(program)`. |

---

## Skill Service

| File | Purpose |
|------|---------|
| `src/services/skill.service.ts` | `SkillService`: `discoverSkills`, `parseSkillFile`, `parseSkillContent`, `matchSkillsToTask`, `applySkill`, **`addSkillFromContent`**, `createSkill`, `formatSkillMarkdown`. |
| `src/utils/skill-parser.ts` | `validateSkill`, skill structure validation. |
| `templates/SKILL.md` | Template used by `skill create --template`. |

---

## Cursur CLI

| File | Purpose |
|------|---------|
| `src/cli/commands/cursur.commands.ts` | Cursur commands: `list`, `skill create`, **`rule add <source>`**, `rule create`, `subagent create`, `command create`, `migrate`. Registers as `cursur` / `cursor`. |
| `src/cli/index.ts` | Registers `registerCursurCommands(program)`. |

---

## Cursur Service

| File | Purpose |
|------|---------|
| `src/services/cursur.service.ts` | `CursurService`: `getCursurRoot`, `listSkills`, `createSkill`, **`addRuleFromContent`**, `listRules`, `createRule`, `getSubagentContents`, `listSubagents`, `createSubagent`, `listCommands`, `createCommand`, `migrateToSkills`. Frontmatter parsing for rules/skills. |
| `src/api/routes/cursur.routes.ts` | API routes for cursur (list/create skills, rules, etc.). |

---

## GitHub / Remote Fetch

| File | Purpose |
|------|---------|
| `src/services/remote-fetch.service.ts` | **`fetchRemoteContent(source, options)`**, `resolveSourceToUrl`, `inferNameFromUrl`, `inferNameFromContent`, **`parseRuleSummaryForPreview`**. URL + GitHub owner/repo[/path]; 512 KB limit; raw content + inferred name. |
| (no Octokit for raw content) | Raw GitHub content via `https://raw.githubusercontent.com/...`; no auth in current implementation. |

---

## CLI Utils

| File | Purpose |
|------|---------|
| `src/cli/utils/approval.ts` | **`showPreviewSummary(summary, title?)`**, **`confirmApproval({ yes, dryRun, message })`**. Shared approval flow; handles non-TTY, --yes, --dry-run. |
| `src/cli/utils/output.ts` | `formatTable`, `formatJSON`, `formatSuccess`, `formatError`, `formatWarning`, `formatInfo`, `formatSection`. |
| `src/cli/utils/prompts.ts` | `selectProject`, `selectTask`, `selectAgent`, `selectState` (inquirer prompts). |
| `src/cli/utils/validators.ts` | CLI input validators if any. |

---

## Config

| File | Purpose |
|------|---------|
| (no dedicated config for skill/rule add) | Workspace path from `--workspace` or `process.cwd()`; cursur dir from `--cursur-dir` or `CURSUR_DIR`; skill dir from `SKILLS_DIR` or `.opencode/skills`. |

---

## Docs

| File | Purpose |
|------|---------|
| `docs/CURSUR_USAGE.md` | Cursur CLI usage; **`skill add`** and **`cursur rule add`** documented (Option A for external skills; “Add rule from URL or GitHub”). |
| `docs/ISSUE_95_BACKLOG.md` | Issue #95 backlog: 10 items (CRITICAL/HIGH/MEDIUM/LOW). |
| `docs/ISSUE_95_FILES_TO_INSPECT.md` | This file. |

---

## Tests

| File | Purpose |
|------|---------|
| `src/services/__tests__/remote-fetch.service.test.ts` | Unit tests: `resolveSourceToUrl`, `inferNameFromUrl`, `inferNameFromContent`, `parseRuleSummaryForPreview`. |
| `src/services/__tests__/skill.service.test.ts` | Skill service unit tests (discovery, parsing, matching, etc.). |
| `src/services/__tests__/cursur.service.test.ts` | Cursur service unit tests (list/create skills, rules, migrate, etc.). |
| `src/cli/commands/__tests__/cursur.commands.test.ts` | Cursur CLI tests (mocks `cursurService`). |
| `src/utils/__tests__/skill-parser.test.ts` | Skill parser validation tests. |
| `src/temporal/activities/__tests__/skill.activities.test.ts` | Skill-related Temporal activities tests. |
| `src/api/routes/__tests__/cursur.routes.test.ts` | Cursur API route tests. |

---

*Generated for Issue #95 (CLI to add skills/rules with optional GitHub source and approval flow).*
