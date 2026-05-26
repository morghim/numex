# Build-and-Fix Workflow Guide / دليل سير عمل البناء والإصلاح

## Overview / نظرة عامة

The Build-and-Fix workflow automates the build→fail→fix→rebuild cycle. When triggered, it runs the build command; if it fails, an AI agent analyzes the errors, applies fixes, and re-runs the build until it passes.

---

## Triggering Build-and-Fix / بدء البناء والإصلاح

### Via Webhook Command

Comment on any Issue or PR:
```
@numrh-saas /build-and-fix
```

### Via CLI

```bash
npm run cli workflow start build-and-fix \
  --repo owner/repo \
  --issue 42 \
  --workspace ./workspaces/my-project
```

---

## How It Works / كيف يعمل

```
1. Detect project type and monorepo structure
2. Build learned context (auto-rules + auto-skills + KB entries)
3. Inject learned context into the agent prompt
4. Run smart build (only affected workspaces in monorepos)
5. If build passes → post success comment, done
6. If build fails:
   a. Agent analyzes build error output
   b. Agent applies code fixes
   c. Re-run build
   d. If fixed → commit changes, create/update PR
   e. If still failing → report error with details
```

### Key Features

| Feature | Description |
|---------|-------------|
| **Monorepo support** | Detects monorepo structure, only builds affected workspaces |
| **Smart build** | Uses `yarn build` with workspace-aware configuration |
| **Learned context** | Injects past build fix patterns into the agent prompt |
| **Auto-commit** | On success, commits fixes and creates/updates a draft PR |
| **Error reporting** | On failure, posts detailed error log as a comment |

---

## Workflow Steps / خطوات سير العمل

### Step 1: Project Detection

The workflow finds the project by workspace path or GitHub repo name. If not found, it posts:
> ⚠️ **Build-and-fix failed** — Project not found for workspace or repo.

### Step 2: Learned Context

Before the agent runs, the system:
- Loads **active auto-rules** (e.g., "always check TypeScript strict mode errors")
- Finds **matching auto-skills** (e.g., build-fix patterns from similar past tasks)
- Queries the **knowledge base** for relevant entries

This context is prepended to the agent prompt so it can apply known fixes faster.

### Step 3: Build Execution

The build runs in an isolated snapshot workspace:
```bash
yarn build  # or detected monorepo build command
```

### Step 4: Fix Cycle

If the build fails, the agent:
1. Reads the full build error output
2. Identifies root causes (type errors, missing imports, syntax errors, etc.)
3. Applies targeted fixes to the source files
4. Re-runs the build to verify

### Step 5: Result

**On success:**
> ✅ **Build fixed** — Agent applied code changes and `yarn build` now passes.

**On failure (agent couldn't fix):**
> ❌ **Build-and-fix failed** — See error details below.

---

## Monorepo Behavior / سلوك المونوريبو

For monorepo projects, the workflow:
1. Detects which workspaces are affected by current changes
2. Builds only those workspaces (not the entire monorepo)
3. This dramatically reduces build time for large projects

---

## Learning from Build Failures / التعلم من فشل البناء

Build failure patterns are recorded in the learning loop:
- **Type errors** that appear repeatedly generate auto-rules
- **Common fix patterns** (e.g., "add missing import") become auto-skills
- Future build-and-fix runs benefit from previously learned fixes

View what the system has learned:
```bash
# See patterns related to build failures
npm run cli learning patterns --workspace ./workspaces/my-project

# See auto-skills for build fixes
npm run cli learning skills --workspace ./workspaces/my-project
```

---

## Tips / نصائح

- Run `/build-and-fix` after merging changes that might break the build
- The agent handles TypeScript, ESLint, and common build tool errors
- For lint-only issues, use `/lint` instead (faster, no fix cycle)
- Use `/check` first if you just want to see if the build passes without fixing

---

*Last Updated: February 2026*
