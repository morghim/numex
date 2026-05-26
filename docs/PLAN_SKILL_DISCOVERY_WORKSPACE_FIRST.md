# Full Plan: Workspace-First Skill Discovery and Add

**Principle:** Before any search, analyze the workspace codebase and detect **exact skills the workspace needs**. Then search, analyze security, get user approval, and add only Cursor-compatible skills to the project.

---

## Overview

| Phase | What happens |
|-------|----------------|
| **1. Workspace analysis** | Scan codebase once; produce structured analysis (stack, patterns, conventions, existing skills). |
| **2. Skill needs detection** | From analysis, derive a concrete list of “needed skill topics” (and optionally existing-skill gaps). |
| **3. Search** | Search skills website/registry (or GitHub) using those topics; get candidate sources (URLs / owner/repo). |
| **4. Security analysis** | For each candidate, run static security checks (no execution); produce a risk summary. |
| **5. User approval** | Show preview + security summary; user approves which skills to add (or none). |
| **6. Add to project** | Validate Cursor compatibility; write to project skill dir (e.g. `.cursur/skills/<name>/SKILL.md`). |

---

## Step-by-step plan

### Phase 1: Analyze workspace codebase (before any search)

**Goal:** One-shot analysis of the workspace that will drive “what skills are needed.” No search yet.

| Step | Action | Output / Notes |
|------|--------|----------------|
| 1.1 | **Resolve workspace path** | Use CLI `--workspace` or current directory; validate path exists and is readable. |
| 1.2 | **Run codebase analysis** | Reuse/extend existing `CodebaseAnalysis` (e.g. `analyzeCodebase(workspacePath)` in `codebase-analysis.service.ts`). Collect: primary language, languages list, framework (react, nextjs, vue, nodejs, laravel, flutter, etc.), package manager, backend/frontend/test/config file patterns, dependencies, suggested agent types (orchestrator, backend, frontend, qa, devops). |
| 1.3 | **Run project profile (optional but recommended)** | Reuse `ProjectProfile` (e.g. `project-profile.service.ts`): tech stack, test command, conventions string. Merge or attach to analysis. |
| 1.4 | **Discover existing skills in workspace** | Call `skillService.discoverSkills(workspacePath)` (and if applicable, Cursur list for `.cursur/skills`). Get list of already-installed skill names + their metadata (description, triggers, frameworks, filePatterns). |
| 1.5 | **Detect conventions and workflows** | Optional: scan for `CONTRIBUTING.md`, `.github/`, `README`, CI config (e.g. GitHub Actions), lint/config files (ESLint, Prettier, etc.). Infer: commit conventions, PR workflow, test/lint requirements. |
| 1.6 | **Produce workspace analysis result** | Single structured object (e.g. `WorkspaceSkillContext`) containing: `analysis` (codebase + profile), `existingSkillNames`, `existingSkills` (summary), `conventions` (short list), `suggestedAgentTypes`. Persist in memory for the rest of the flow (no search yet). |

**Existing code to reuse:**  
- `analyzeCodebase()` → `CodebaseAnalysis`  
- `getProjectProfile()` (or equivalent) → `ProjectProfile`  
- `skillService.discoverSkills(workspacePath)` → list of skills already in workspace  

**Deliverable:** A “workspace analysis” module or function that returns `WorkspaceSkillContext` used in Phase 2.

---

### Phase 2: Detect exact skills needed for workspace

**Goal:** From Phase 1 output, compute a concrete list of “needed skill topics” (and optionally “gaps” vs existing skills). Still no search.

| Step | Action | Output / Notes |
|------|--------|----------------|
| 2.1 | **Map stack → skill topics** | Use analysis.framework, analysis.languages, analysis.dependencies to derive topic tags. Examples: `react` → ["React", "React Native", "JSX"]; `nextjs` → ["Next.js", "React", "Vercel"]; `typescript` → ["TypeScript"]; `laravel` → ["Laravel", "PHP"]; test frameworks (Jest, Vitest) → ["testing", "unit tests"]; ESLint/Prettier → ["lint", "formatting"]. Produce a list: `requiredTopics: string[]`. |
| 2.2 | **Map agent types → skill topics** | Use analysis.suggestions.agents and analysis.suggestions.fileMappings. For each agent type (backend, frontend, qa, devops), map to searchable topics (e.g. backend → "API", "database"; frontend → "UI", "accessibility"; qa → "testing", "e2e"; devops → "CI", "Docker", "deploy"). Append to `requiredTopics` (deduplicated). |
| 2.3 | **Map conventions → skill topics** | If Phase 1 found commit/PR conventions (e.g. conventional commits, PR template), add topics like "commit message", "PR description". If CI runs tests/lint, add "test", "lint". Append to `requiredTopics`. |
| 2.4 | **Gap analysis (optional)** | For each topic in `requiredTopics`, check if any existing skill (from Phase 1) already covers it. Use existing `matchSkillsToTask`-style logic: e.g. treat topic as a “task title” and score existing skills by description/triggers/frameworks. If best score is below a threshold (e.g. 5), mark topic as “gap” → `neededTopics: string[]` (only topics with no or weak coverage). If you prefer “suggest all relevant skills” instead of strict gaps, then `neededTopics = requiredTopics`. |
| 2.5 | **Produce needed-skill spec** | Output: `NeededSkillSpec { requiredTopics: string[], neededTopics: string[], byAgent?: Record<string, string[]>, framework?: string }`. This is the exact input for “search” in Phase 3. |

**Deliverable:** A “skill needs detector” that takes `WorkspaceSkillContext` and returns `NeededSkillSpec` (no network, no search yet).

---

### Phase 3: Search for skills (using needed topics only)

**Goal:** Use `NeededSkillSpec` to search a skills website/registry or GitHub; get candidate sources (URLs or owner/repo[/path]).

| Step | Action | Output / Notes |
|------|--------|----------------|
| 3.1 | **Build search queries** | From `NeededSkillSpec.neededTopics` (or `requiredTopics`), build one or more search queries (e.g. by keyword, tag, or framework). Optionally rank by `framework` and `byAgent` so backend skills are preferred for backend agent, etc. |
| 3.2 | **Call skills registry/website** | If you have a skills website API: call it with queries; get back list of entries (each with name, description, source URL or owner/repo). If no website: e.g. “search GitHub for SKILL.md” or “search org’s skill repo” and map results to same structure. |
| 3.3 | **Resolve to fetchable sources** | Each result → canonical source (URL or owner/repo/path). Deduplicate by normalized URL/repo. Optionally limit total (e.g. top 10 per topic) to avoid overload. |
| 3.4 | **Output candidate list** | List of `{ source: string, name?: string, description?: string, topics?: string[] }` for Phase 4. No content fetched yet (fetch happens after user narrows down, or fetch all and then filter by security/approval). |

**Deliverable:** A “skill search” step that takes `NeededSkillSpec` and returns a list of candidate sources (no security check yet).

---

### Phase 4: Security analysis of candidate skills

**Goal:** For each candidate, fetch content (reuse existing fetch + size limit), then run static security analysis; produce a risk summary. No execution of skill content.

| Step | Action | Output / Notes |
|------|--------|----------------|
| 4.1 | **Fetch content** | For each candidate source, call existing `fetchRemoteContent(source)` (size limit, etc.). If fetch fails, mark candidate as failed and skip security for it. |
| 4.2 | **Parse skill** | Use `skillService.parseSkillContent(content)` to get structured skill (name, description, commands, scripts, instructions). |
| 4.3 | **Static security checks** | Scan content (and referenced script paths if any) for: (1) Untrusted/dangerous commands: e.g. `rm -rf`, `curl \| sh`, `eval`, writes to sensitive paths; (2) Likely secrets/tokens in examples; (3) Unsafe instructions (e.g. “run as root”, “disable SSL”). Produce `SecurityReport { level: 'low'|'medium'|'high', findings: string[] }`. |
| 4.4 | **Attach report to candidate** | Each candidate now has: content, parsed skill, security report. Store for approval step. |

**Deliverable:** Every candidate that will be shown to the user has a security summary (and optionally “Cursor compatible” flag from structure check). No user approval yet.

---

### Phase 5: User approval (preview + security + confirm)

**Goal:** Show user a clear preview and security summary; require explicit approval before writing anything.

| Step | Action | Output / Notes |
|------|--------|----------------|
| 5.1 | **Show workspace summary** | Briefly show what was detected: “Workspace: React + TypeScript, agents: frontend, backend, qa. Required topics: React, testing, API.” So user sees why these skills were suggested. |
| 5.2 | **Show candidate table** | For each candidate: name, source, short description, security level (and 1-line findings summary), Cursor-compatible yes/no. Reuse existing `showPreviewSummary` / table formatting. |
| 5.3 | **Let user select** | Multi-select (e.g. checklist) or approve one-by-one. Options: “Add selected”, “Skip”, “Dry-run only”. Reuse/extend `confirmMultiSelect` and `confirmApproval`. |
| 5.4 | **Respect non-TTY** | In CI/non-interactive: do not prompt; print message “Run with --yes to add recommended skills” or “Review candidates above and re-run with --approve <names>”. No writes without explicit flag. |
| 5.5 | **Output approved list** | Only approved candidates (with content and parsed skill) proceed to Phase 6. |

**Deliverable:** User (or automation with explicit flags) has approved a subset of candidates; rest are discarded.

---

### Phase 6: Add to project (Cursor-compatible, correct path)

**Goal:** For each approved skill, ensure Cursor compatibility and write to the project’s skill directory so the skill is “in the project” and discoverable.

| Step | Action | Output / Notes |
|------|--------|----------------|
| 6.1 | **Cursor compatibility check** | Validate structure: required frontmatter (name, description), allowed sections, no unsupported blocks. If check fails and policy is “strict”, skip write and report. If “lenient”, optionally fix up or write anyway and mark “may need manual fix.” |
| 6.2 | **Choose target path** | Write to project skill dir: e.g. `.cursur/skills/<name>/SKILL.md` (or configurable). Ensure directory exists; avoid overwriting without user consent (or require `--force` for overwrite). |
| 6.3 | **Write file** | Write skill content to target path. Reuse existing `addSkillFromContent`-style logic but with target under `.cursur/skills` (or same layout Cursor/Cursur expects). |
| 6.4 | **Confirm and list** | Print “Added: .cursur/skills/<name>/SKILL.md” for each. Optionally run `cursur list skills` (or equivalent) so user sees the new skill in the project. |

**Deliverable:** Approved skills are on disk in the project, Cursor-compatible and discoverable. No search or analysis is run in this phase.

---

## End-to-end flow (single run)

1. **Analyze workspace** (Phase 1) → `WorkspaceSkillContext`.
2. **Detect needed skills** (Phase 2) → `NeededSkillSpec`.
3. **Search** (Phase 3) → list of candidate sources.
4. **Fetch + security analysis** (Phase 4) → candidates with content and security report.
5. **User approval** (Phase 5) → approved subset.
6. **Add to project** (Phase 6) → files written under `.cursur/skills/<name>/SKILL.md`.

Optional: **Cache Phase 1** (and optionally Phase 2) per workspace path + mtime so repeated runs don’t re-scan until codebase changes.

---

## What we do **not** do (by design)

- **No search before analysis:** Search (Phase 3) is never started until Phase 1 and Phase 2 are done.
- **No execution of skill content:** Security is static only; we never run commands or scripts from the skill.
- **No add without approval:** In interactive mode, no file is written without user confirm (or explicit --yes/--approve in non-interactive).
- **No non-Cursor skills in project dir:** If you enforce “add to project = .cursur/skills”, only Cursor-compatible skills go there (or you document that “lenient” mode may add and user should validate).

---

## Dependencies on existing code

| Phase | Reuse |
|-------|--------|
| 1 | `codebase-analysis.service.ts` (`analyzeCodebase`), `project-profile.service.ts`, `skill.service.ts` (`discoverSkills`), `cursur.service` list skills if needed. |
| 2 | Same analysis types; optional: `skillService.matchSkillsToTask` for gap scoring. |
| 3 | New or external: registry/website client or GitHub search; output format aligned with current `source` (URL or owner/repo). |
| 4 | `remote-fetch.service.ts` (`fetchRemoteContent`), `skill.service.parseSkillContent`, new security-scanner (static). |
| 5 | `approval.ts` (`showPreviewSummary`, `confirmApproval`, `confirmMultiSelect`), output formatting. |
| 6 | `skill.service.addSkillFromContent`-style write; ensure target is `.cursur/skills/<name>/SKILL.md` and Cursor compatibility check (new or extended validation). |

---

## Summary table

| Step | Name | Input | Output |
|------|------|--------|--------|
| 1 | Analyze workspace | workspace path | WorkspaceSkillContext (analysis, existing skills, conventions) |
| 2 | Detect needed skills | WorkspaceSkillContext | NeededSkillSpec (requiredTopics, neededTopics, byAgent, framework) |
| 3 | Search | NeededSkillSpec | Candidate sources (source, name, description, topics) |
| 4 | Security analysis | Candidate sources | Candidates with content + SecurityReport |
| 5 | User approval | Candidates + security | Approved subset |
| 6 | Add to project | Approved list | Files in .cursur/skills/<name>/SKILL.md, Cursor-compatible |

This plan keeps “analyze workspace and detect exact skills needed” strictly before any search, and ties search and add to that result.
