# Webhook Commands Reference / مرجع أوامر الويب هوك

## Overview / نظرة عامة

Trigger commands by mentioning the bot in **GitHub Issue or PR comments**:

```
@numrh-saas /command [extra instructions]
```

**Idempotency:** Repeating the same command returns "Already processed". Use `/rerun` or add `force` to re-run.

**Discovery-to-execution (discussion → plan → validate → create issues):** See **[HOW_TO_USE_DISCOVERY_TO_EXECUTION.md](HOW_TO_USE_DISCOVERY_TO_EXECUTION.md)** for step-by-step usage of `/proceed-to-plan`, `/approve-plan`, `/reject-plan`, and the CLI.

---

## Quick Reference Table / جدول مرجعي سريع

| Command | Works On | Description |
|---------|----------|-------------|
| `/fix` | Issues, PRs | Agent fixes the issue automatically, creates/updates PR |
| `/implement` | Issues, PRs | Agent implements from issue description |
| `/continue` | Issues, PRs | Resume existing session, continue work |
| `/review` | PRs only | Comprehensive AI code review with inline comments |
| `/plan` | Issues, PRs | Generate implementation plan with todos |
| `/proceed-to-plan` | Issues, PRs | After discussion: proceed to planning (runs same planning workflow as `/plan`) |
| `/approve-plan` | Issues, PRs | Approve the plan so sub-issues can be created from it (see [HOW_TO_USE_DISCOVERY_TO_EXECUTION.md](HOW_TO_USE_DISCOVERY_TO_EXECUTION.md)) |
| `/reject-plan` | Issues, PRs | Reject the plan; sub-issues will not be created from it |
| `/build-and-fix` | Issues, PRs | Run build; if it fails, agent fixes and re-runs |
| `/check` | Issues, PRs | Run safe checks (default: `yarn build`) |
| `/tests` | Issues, PRs | Run tests; add `full` for `yarn test` too |
| `/lint` | Issues, PRs | Run linting via Temporal workflow |
| `/refactor` | Issues, PRs | Agent refactors/improves code quality |
| `/security` | PRs only | Security-focused PR review |
| `/diff-summary` | PRs only | Summarize PR diff (files, additions, deletions) |
| `/commit-push` | Issues, PRs | Commit and push changes with a message |
| `/scope` | Issues, PRs | Analyze minimal change scope and rollback strategy |
| `/explain` | Issues, PRs | Explain how the current implementation works |
| `/summarize` | Issues, PRs | Summarize thread into requirements and open questions |
| `/closeout` | Issues, PRs | Write closeout notes with risk assessment |
| `/rerun` | Issues, PRs | Re-run the most recent command |
| `/fix-pr` | PRs only | Fix issues in the pull request (PR-focused fix workflow) |
| `/validate-implementation` | Issues, PRs | Check if implementation covers issue requirements; stores result for `/fix-validate` |
| `/fix-validate` | Issues, PRs | Fix gaps from last `/validate-implementation` (run validate first) |
| `/help` | Issues, PRs | Show command help |
| `/status` | Issues, PRs | Show recent command history |

---

## Detailed Command Reference / مرجع الأوامر المفصل

### `/fix` — Auto-Fix Issue

Assigns the issue to an AI agent that analyzes the problem and implements a fix.

**Usage:**
```
@numrh-saas /fix
```

**Behavior:**
- On **Issues**: Creates a task, assigns an agent, agent implements fix, creates draft PR
- On **PRs**: Finds the linked issue (via `Fixes #123` in PR body), then starts the fix workflow

**What happens:**
1. Agent analyzes the issue description
2. Creates an isolated workspace
3. Implements the fix
4. Commits changes and creates/updates a draft PR
5. Posts completion comment with PR link

**Example:**
```
@numrh-saas /fix
```
> 🤖 **Fix started** — Workflow ID: `agent-coord-owner-repo-42-1706...`

---

### `/implement` — Implement Feature

Agent implements the feature described in the issue, with optional extra instructions.

**Usage:**
```
@numrh-saas /implement [optional extra instructions]
```

**Behavior:**
- On **Issues**: Reads issue title/body, creates task, agent implements
- On **PRs**: Finds linked issue, implements within the PR branch

**Example:**
```
@numrh-saas /implement Focus on the backend API first, use Express
```

---

### `/continue` — Resume Session

Resumes an existing agent session for this issue/PR. If no session exists, starts a new workflow.

**Usage:**
```
@numrh-saas /continue [optional additional instructions]
```

**Behavior:**
- Finds existing session for this repo+issue
- If session exists: resumes in the same workspace with new instructions
- If no session exists: starts the agent coordination workflow from scratch

**Example:**
```
@numrh-saas /continue Now add input validation to the login form
```

---

### `/review` — Comprehensive PR Review

Performs a line-by-line AI code review covering business logic, code quality, security, and technical concerns.

**Usage (PRs only):**
```
@numrh-saas /review
```

**Behavior:**
1. Creates PR checkout worktree
2. Agent analyzes every changed line
3. Submits GitHub review with inline comments (APPROVE or REQUEST_CHANGES)
4. Includes todo coverage analysis if applicable
5. Records review feedback in the learning loop for future improvements

**Review categories:**
- **Business Logic** — correctness, edge cases, requirements
- **Code Quality** — readability, duplication, naming
- **Security** — injection, auth, data exposure
- **Technical** — performance, error handling, testing

**Example output:**
> 🔍 **PR review workflow started** — Review will run in the background.
> ✅ **Comprehensive review submitted (REQUEST_CHANGES)**

---

### `/plan` — Generate Implementation Plan

Creates a structured implementation plan with steps, todos, and file references.

**Usage:**
```
@numrh-saas /plan [optional focus area]
```

**Behavior:**
- On Issues: Analyzes issue description, generates plan
- On PRs: Analyzes PR diff and changed files, generates plan
- Creates todos in the task system for tracking

**Example:**
```
@numrh-saas /plan Focus on database schema changes
```

---

### `/proceed-to-plan` — Proceed to Planning (Issue #90)

After a discussion phase, use this command to start the planning workflow. It runs the same planning workflow as `/plan` and is intended as the explicit “done with discussion, proceed to planning” trigger.

**Usage:**
```
@numrh-saas /proceed-to-plan [optional focus area]
```

**Behavior:** Same as `/plan` — starts the planning workflow and posts the plan when complete. When enabled, the flow continues with plan validation and (if approved) creation of issues/tasks from the plan. **Idempotency:** `/proceed-to-plan` reuses the same command-run key as `/plan`; a second run on the same issue returns "Already processed" unless you add `force` (e.g. `@numrh-saas /proceed-to-plan force`) or use `/rerun`.

**How to use (step-by-step):** See **[HOW_TO_USE_DISCOVERY_TO_EXECUTION.md](HOW_TO_USE_DISCOVERY_TO_EXECUTION.md)** for the full flow (discussion → /proceed-to-plan → /approve-plan or /reject-plan → create issues).  
**See also:** Design and CLI: [ISSUE_90_DISCOVERY_TO_EXECUTION.md](ISSUE_90_DISCOVERY_TO_EXECUTION.md). CLI: `npx tsx src/cli/index.ts workflow discovery --repo <owner/repo> --issue <number>` (optional `--workspace <path>`); run `workflow discovery --help` for options.

---

### `/approve-plan` and `/reject-plan` — Plan validation (Issue #90)

After a plan is posted (from `/plan` or `/proceed-to-plan`), you can approve or reject it so the system knows whether to create sub-issues from the plan.

**Approve (allow creating sub-issues):**
```
@numrh-saas /approve-plan
```

**Reject (do not create sub-issues):**
```
@numrh-saas /reject-plan
```

If you do nothing, a timeout applies (e.g. 24h); then behavior depends on config (e.g. skip creating issues and post instructions). Full flow: [HOW_TO_USE_DISCOVERY_TO_EXECUTION.md](HOW_TO_USE_DISCOVERY_TO_EXECUTION.md).

---

### `/build-and-fix` — Build and Auto-Fix

Runs the build command; if it fails, an agent automatically fixes the errors and re-runs the build.

**Usage:**
```
@numrh-saas /build-and-fix
```

**Behavior:**
1. Detects monorepo structure (only builds affected workspaces)
2. Runs `yarn build` (smart build)
3. If build passes: posts success comment
4. If build fails: agent analyzes errors, applies fixes, re-runs build
5. If fixed: commits changes and creates/updates PR
6. Records build failure patterns in the learning loop

**Example output:**
> ✅ **Build fixed** — Agent applied code changes and `yarn build` now passes.

---

### `/check` — Run Safe Checks

Runs allowlisted checks (default: `yarn build`) in a snapshot workspace.

**Usage:**
```
@numrh-saas /check
```

**Behavior:**
- Creates isolated snapshot workspace
- Runs `yarn build` (safe, read-only)
- Posts results as a comment
- Cleans up snapshot

---

### `/tests` — Run Tests

Runs safe checks, optionally including full test suite.

**Usage:**
```
@numrh-saas /tests         # Default: yarn build only
@numrh-saas /tests full    # Full: yarn build + yarn test
```

**Example:**
```
@numrh-saas /tests full
```

---

### `/lint` — Run Linting

Runs linting via a Temporal workflow.

**Usage:**
```
@numrh-saas /lint
```

**Behavior:**
- Starts a lint workflow in Temporal
- Runs ESLint on the codebase
- Posts results when complete

---

### `/refactor` — Code Refactoring

Agent refactors and improves code quality, then runs checks.

**Usage:**
```
@numrh-saas /refactor [optional focus area]
```

**Behavior:**
- On Issues: Agent refactors code related to the issue
- On PRs: Finds linked issue, refactors in the PR workspace
- Runs `/check` after refactoring

**Example:**
```
@numrh-saas /refactor Reduce complexity in the auth module
```

---

### `/security` — Security Review

Performs a security-focused code review on a PR.

**Usage (PRs only):**
```
@numrh-saas /security
```

**Behavior:**
- Creates PR checkout snapshot
- Runs security-focused review
- Submits REQUEST_CHANGES review with findings
- Posts summary comment

---

### `/diff-summary` — PR Diff Summary

Shows a quick summary of all files changed in a PR.

**Usage (PRs only):**
```
@numrh-saas /diff-summary
```

**Example output:**
> ## Diff summary
> - Files: **12**
> - Additions: **450**
> - Deletions: **120**
>
> ### Files (top)
> - `src/services/auth.ts` (modified) +85 -12
> - `src/api/routes/user.ts` (added) +120 -0

---

### `/commit-push` — Commit and Push

Commits pending changes in the agent workspace and pushes to the branch.

**Usage:**
```
@numrh-saas /commit-push Your commit message here
```

**Requirements:**
- A commit message is **required** after the command
- Must have an existing workspace with uncommitted changes

**Example:**
```
@numrh-saas /commit-push fix: add input validation for login endpoint
```

---

### `/scope` — Change Scope Analysis

Provides a minimal change scope analysis with impacted files and rollback strategy.

**Usage:**
```
@numrh-saas /scope
```

---

### `/explain` — Explain Implementation

Explains how the current implementation works, referencing key modules and flows.

**Usage:**
```
@numrh-saas /explain
```

---

### `/summarize` — Summarize Thread

Summarizes the issue/PR thread into requirements, acceptance criteria, and open questions.

**Usage:**
```
@numrh-saas /summarize
```

---

### `/closeout` — Write Closeout Notes

Generates closeout documentation with summary, risk assessment, and verification checklist.

**Usage:**
```
@numrh-saas /closeout
```

---

### `/rerun` — Re-run Last Command

Re-runs the most recent command on this issue/PR.

**Usage:**
```
@numrh-saas /rerun
```

---

### `/fix-pr` — Fix Issues in Pull Request

PR-only command. Starts an agent workflow to fix issues in the current pull request (e.g. review feedback, build failures). Use on a **PR comment**; on an issue the bot will ask you to run it on the PR.

**Usage:**
```
@numrh-saas /fix-pr
```

---

### `/validate-implementation` — Validate Implementation vs Requirements

Runs a validation workflow that checks whether the current implementation (PR changed files or branch) covers the issue requirements. The result is stored and can be used by `/fix-validate`. For best results, run this on a **PR comment** once the PR is open; on an issue-only thread there is no PR context.

**Usage:**
```
@numrh-saas /validate-implementation
```

**See also:** [VALIDATE_IMPLEMENTATION_CONTEXT.md](VALIDATE_IMPLEMENTATION_CONTEXT.md), [VALIDATE_IMPLEMENTATION_RESULT_JSON.md](VALIDATE_IMPLEMENTATION_RESULT_JSON.md).

---

### `/fix-validate` — Fix Gaps From Last Validation

Uses the most recent `/validate-implementation` result for this issue/PR and starts an agent to fix the reported gaps. If no prior validation result exists, the bot posts a message asking you to run `/validate-implementation` first.

**Usage:**
```
@numrh-saas /validate-implementation   # run first
@numrh-saas /fix-validate              # then fix reported gaps
```

---

### `/help` and `/status`

- **`/help`** — Replies with a list of all commands and usage.
- **`/status`** — Shows recent command history for this issue/PR.

---

You can add `force` to any command to bypass idempotency:
```
@numrh-saas /review force
```

---

## How It Works / كيف يعمل

1. **You comment** `@numrh-saas /command` on a GitHub Issue or PR
2. **GitHub sends a webhook** to your server
3. **The dispatcher** parses the command and routes to the correct handler
4. **Idempotency check**: prevents duplicate processing
5. **The handler** creates a Temporal workflow or runs the operation
6. **Results are posted** as GitHub comments on the same issue/PR
7. **Learning loop** records patterns from reviews and build fixes

---

## Tips / نصائح

- You can combine extra instructions with most commands: `@numrh-saas /fix Focus on the error handler`
- Use `/plan` before `/implement` to review the approach first
- Use `/review` after any PR is ready — it creates inline review comments
- The `/build-and-fix` command handles monorepos automatically
- All operations run in **isolated snapshot workspaces** — your main repo is never modified directly

---

*Last Updated: February 2026*
