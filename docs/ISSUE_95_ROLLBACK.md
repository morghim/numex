# Issue #95 — Rollback

How to disable or roll back the “add skill/rule from URL or GitHub” feature. **No database or schema changes** were introduced; the feature is **new CLI subcommands only**. Disable by removing their registration.

---

## What was added

- **CLI:** `skill add <source>` (in `src/cli/commands/skill.commands.ts`)
- **CLI:** `cursur rule add <source>` (in `src/cli/commands/cursur.commands.ts`)
- **Supporting code:** `src/services/remote-fetch.service.ts`, `src/cli/utils/approval.ts`, and methods `skillService.addSkillFromContent`, `cursurService.addRuleFromContent`

No migrations, no new tables, no schema changes. Existing commands (`skill list/show/create/apply`, `cursur rule create`, etc.) are unchanged.

---

## How to disable (remove subcommands only)

To hide the new behavior without deleting the supporting modules:

1. **Remove `skill add` registration**  
   In `src/cli/commands/skill.commands.ts`, delete (or comment out) the block that registers the `add <source>` command: the block starting with `// Add skill from URL or GitHub` and the associated `.command('add <source>')` through its `.action(...)` (lines ~189–223).  
   Result: `skill add` will no longer appear; `skill list`, `show`, `create`, `apply` still work.

2. **Remove `cursur rule add` registration**  
   In `src/cli/commands/cursur.commands.ts`, delete (or comment out) the block that registers `rule add <source>`: the block starting with `// Rule add:` and the associated `.command('add <source>')` through its `.action(...)` (lines ~147–192).  
   Result: `cursur rule add` will no longer appear; `cursur rule create`, `cursur list`, etc. still work.

3. **Rebuild**  
   Run `npm run build`. No DB or migration steps.

Supporting code (remote-fetch, approval, `addSkillFromContent`, `addRuleFromContent`) can remain; it is only used by these two subcommands. To remove it as well, delete or revert the corresponding files and methods (see ISSUE_95_FILES_TO_INSPECT.md).

---

## No DB/schema rollback

- There are **no migrations** to revert.
- There are **no new tables or columns** for this feature.
- Skills and rules are stored as files under `.opencode/skills` and `.cursur/rules`; removing the commands does not modify existing files.
