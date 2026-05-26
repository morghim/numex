# Cursur CLI and .cursur Layout

This document describes how to use the Cursur CLI and the `.cursur/` directory layout for skills, rules, subagents, and commands. The Cursur CLI is part of the OpenCode GitHub Bridge and operates on `.cursur/` as the source of truth (no migration to `.cursor/` unless you configure it).

## Prerequisites

- Run CLI from the project root or pass `--workspace <path>`.
- Optional: set `CURSUR_DIR` to use a directory other than `.cursur` (e.g. `.cursor`).

## Commands

### List

List skills, rules, subagents, or commands:

```bash
# List all (skills, rules, subagents, commands)
npx tsx src/cli/index.ts cursur list
# or: opencode-bridge cursur list

# List one kind
opencode-bridge cursur list skills
opencode-bridge cursur list rules
opencode-bridge cursur list subagents
opencode-bridge cursur list commands

# JSON output
opencode-bridge cursur list --json
opencode-bridge cursur list skills --json

# Custom workspace
opencode-bridge cursur list --workspace /path/to/repo
```

### Create skill

Create a skill in `.cursur/skills/<name>/SKILL.md`:

```bash
opencode-bridge cursur skill create api-review --description "Review API routes"
# Prompts for description if --description is omitted
opencode-bridge cursur skill create my-skill
```

### Adding external skills from Git

You can add skills in two ways:

**Option A – CLI (recommended):** Use `skill add <source>` to fetch from a URL or GitHub and add to `.opencode/skills/`. Flow: fetch → show preview → confirm (or use `--yes` / `--dry-run`). In non-interactive environments (e.g. CI), use `--yes` to add without prompting.

**Options:** `--workspace <path>`, `--yes` (skip confirmation), `--dry-run` (preview only, no write).

```bash
# From URL
opencode-bridge skill add https://raw.githubusercontent.com/org/repo/main/skills/foo.md

# From GitHub (path defaults to SKILL.md at repo root)
opencode-bridge skill add owner/repo
opencode-bridge skill add owner/repo/path/to/SKILL.md

# Custom workspace
opencode-bridge skill add owner/repo --workspace /path/to/repo

# Non-interactive / dry run
opencode-bridge skill add owner/repo --yes
opencode-bridge skill add https://example.com/skill.md --dry-run
```

**Add all skills from a repo (clone → preview → approve selection → add):** Use `skill add-repo <owner/repo>` to clone the repo, discover all `SKILL.md` files, show a table, and let you select which skills to add (or `--yes` to add all, `--dry-run` to preview only). Requires `git` to be installed.

```bash
opencode-bridge skill add-repo owner/repo --workspace /path/to/repo
opencode-bridge skill add-repo owner/repo --branch main --yes
opencode-bridge skill add-repo owner/repo --dry-run
```

**Validate a skill (parse and structure checks):** Use `skill validate <name>` to run validation (e.g. name and description present) on an existing skill. Skills are stored under `.opencode/skills/<name>/SKILL.md` so they are discoverable by `skill list` and `skill validate`.

```bash
opencode-bridge skill validate my-skill --workspace /path/to/repo
opencode-bridge skill validate my-skill --json
```

**Option B – Manual copy:** Clone the repository and copy the skill folder into `.cursur/skills/`:

```bash
# Example: git-workflow-skill
git clone --depth 1 https://github.com/netresearch/git-workflow-skill.git /tmp/git-workflow-skill
cp -r /tmp/git-workflow-skill/skills/git-workflow .cursur/skills/
```

The skill must contain a `SKILL.md` file (with `name` and `description` in YAML frontmatter). References and scripts in subfolders (e.g. `references/`, `scripts/`) are kept alongside `SKILL.md`.

Verify with:

```bash
opencode-bridge cursur list skills
```

The **git-workflow** skill is already added in this repo under `.cursur/skills/git-workflow/`. It provides patterns for branching, Conventional Commits, PR workflows, and CI/CD.

### Add rule from URL or GitHub

Add a rule from a URL or GitHub repo (with optional path). Flow: fetch → show preview (name, description) → confirm (or use `--yes` / `--dry-run`). Writes to `.cursur/rules/<name>.mdc`. In non-interactive environments (e.g. CI), use `--yes` to add without prompting.

**Options:** `--workspace <path>`, `--yes` (skip confirmation), `--dry-run` (preview only, no write).

```bash
# From URL
opencode-bridge cursur rule add https://raw.githubusercontent.com/org/repo/main/rules/ts.mdc

# From GitHub (path defaults to rule.mdc at repo root)
opencode-bridge cursur rule add owner/repo
opencode-bridge cursur rule add owner/repo/path/to/rule.mdc

# Custom workspace
opencode-bridge cursur rule add owner/repo --workspace /path/to/repo

# Non-interactive / dry run
opencode-bridge cursur rule add owner/repo/rules/foo.mdc --yes
opencode-bridge cursur rule add https://example.com/rule.mdc --dry-run
```

### Create rule

Create a rule in `.cursur/rules/<name>.mdc`:

```bash
opencode-bridge cursur rule create typescript-standards --description "TS conventions" --globs "**/*.ts"
opencode-bridge cursur rule create core --description "Core standards" --always-apply
```

### Create subagent

Create a subagent in `.cursur/agents/<name>.md`:

```bash
opencode-bridge cursur subagent create code-reviewer --description "Reviews code for quality"
```

### Migrate to skills

Convert "applied intelligently" rules (no globs, no alwaysApply) and all slash commands into skills under `.cursur/skills/`:

```bash
opencode-bridge cursur migrate
# Remove original rule/command files after migration
opencode-bridge cursur migrate --delete-originals
```

## .cursur layout

| Path | Purpose |
|------|--------|
| `.cursur/skills/` | Agent skills (directory per skill with `SKILL.md`). |
| `.cursur/skills-cursor/` | Built-in Cursor skills (create-skill, create-rule, etc.); do not remove. |
| `.cursur/rules/` | Cursor rules (`.mdc` files with description, optional globs, alwaysApply). |
| `.cursur/agents/` | Subagent definitions (`.md` files with name, description, and system prompt body). |
| `.cursur/commands/` | Slash commands (`.md` files; can be migrated to skills with `cursur migrate`). |

- **Skills**: Each skill is a directory `<name>/` containing `SKILL.md` with YAML frontmatter (`name`, `description`) and markdown body. The existing `skill` CLI and Temporal workflows discover any `**/SKILL.md` under the workspace, including `.cursur/skills/` and `.cursur/skills-cursor/`.
- **Rules**: Rules are `.mdc` files with frontmatter (`description`, optional `globs`, `alwaysApply`). File-specific rules use `globs` (e.g. `**/*.ts`). "Applied intelligently" rules have no globs and no `alwaysApply: true` and can be migrated to skills.
- **Subagents**: Each subagent is a `.md` file with frontmatter (`name`, `description`) and a body used as the system prompt. Optional: the platform can load these for Temporal subagent orchestration (see optional implementation).
- **Commands**: Slash commands are plain `.md` files (name = filename). Use `cursur migrate` to convert them to skills with `disable-model-invocation: true`.

## Cursor IDE and .cursur

If your Cursor IDE reads from `.cursor/` instead of `.cursur/`, you can:

- Symlink: `ln -s .cursur .cursor` (in the repo root), or
- Set `CURSUR_DIR=.cursor` when running the CLI so the CLI writes to `.cursor/` while still using the same layout.

The CLI always uses `CURSUR_DIR` (default `.cursur`) relative to the workspace path.

## Scripts and agent-triggered add

You can run `skill add` and `cursur rule add` from scripts or from an agent after a human has approved the source:

- **Scripts / CI:** Use `--yes` so the CLI does not prompt (e.g. `opencode-bridge skill add <url> --yes --workspace /path`). Ensure the source is trusted; the CLI shows a preview when run interactively with `--dry-run` first.
- **Agent-triggered add (optional):** After a user approves adding a skill or rule (e.g. in a UI or chat), an agent or automation can run the CLI with `--yes` to perform the add without prompting. Example: `opencode-bridge skill add https://example.com/skill.md --yes --workspace /path/to/repo`. The same flow applies to `cursur rule add`. Approval should happen outside the CLI (e.g. user confirms in your app) before invoking the CLI with `--yes`.

Fetched content is limited to **512 KB** and must be non-empty; see ISSUE_95_RISKS.md for more on safety and rate limits.

## Initial content

After implementation, the repo includes:

- **Skills**: `api-review`, `commit-message`, `git-workflow` (in `.cursur/skills/`). `git-workflow` is from [netresearch/git-workflow-skill](https://github.com/netresearch/git-workflow-skill).
- **Rule**: `typescript-standards.mdc` (applies to `**/*.ts`) in `.cursur/rules/`.
- **Subagent**: `code-reviewer.md` in `.cursur/agents/`.

Create more with the commands above or by adding files under `.cursur/` following the same format.
