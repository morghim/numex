# Git Worktree: Six Actionable Items (HIGH / MEDIUM / LOW)

Six actionable items aligned with **required** and **optional** work for `createWorktreeOnRemoteBranch` and related code.

---

## Required Work

| # | Priority | Item | Status |
|---|----------|------|--------|
| 1 | **HIGH** | Add remote-branch existence check in `createWorktreeOnRemoteBranch`: run `git ls-remote <remote> refs/heads/<branch>` before fetch; if ref is missing, throw: `Branch '<branch>' does not exist on remote '<remote>'`. | ✅ Done (`src/utils/git-worktree.ts` lines 346–361) |
| 2 | **HIGH** | Validate `remoteBranch` parsing: after `split('/')`, require non-empty `remoteName` and `branchName`; throw clear error for malformed input (e.g. `origin`, `origin/`). | ✅ Done (`src/utils/git-worktree.ts` lines 335–344) |
| 3 | **MEDIUM** | Add unit tests for `createWorktreeOnRemoteBranch`: branch exists vs missing (mock `execCommand`); malformed `remoteBranch`; branch names with slashes; rethrow of `ls-remote` errors (e.g. network). | ✅ Done (`src/utils/__tests__/git-worktree.test.ts` lines 251–329) |
| 4 | **MEDIUM** | In `workspace-snapshot.ts`, ensure the “branch does not exist on remote” error is **not** treated as “already checked out”; run fallback only when branch is actually already checked out (`BRANCH_ALREADY_CHECKED_OUT` / “already checked out”). | ✅ Done (`src/services/workspace-snapshot.ts` lines 342–345) |

---

## Optional Work

| # | Priority | Item | Status |
|---|----------|------|--------|
| 5 | **MEDIUM** | Handle `ls-remote` edge cases: distinguish “branch missing” (empty stdout) from network/remote errors; do not mask network/auth errors as “branch missing”. | ✅ Done (network/auth errors are rethrown as-is; only empty stdout triggers branch-missing error) |
| 6 | **LOW** | (Optional) Add strict mode to `createWorktree`, e.g. `requireExistingBranch?: boolean`, so callers can require “existing branch only” and get an early, clear error when the local branch does not exist. Document and keep default `false` for backward compatibility. | ✅ Done (`src/utils/git-worktree.ts`: optional 5th param; throws when true and branch missing locally and on origin) |

---

## Summary

- **Required**: Items 1–4 are implemented and tested.
- **Optional**: Item 5 and item 6 are implemented (strict mode `requireExistingBranch` added to `createWorktree`).

## Network / auth

`git ls-remote` uses the same remote and repo as the subsequent `git fetch`; auth and network requirements are unchanged (no extra credentials or config).

## Relevant Files

| File | Role |
|------|------|
| `src/utils/git-worktree.ts` | Main implementation (`createWorktreeOnRemoteBranch`, validation, `ls-remote` check) |
| `src/utils/shell.ts` | `execCommand` / `escapeShell` |
| `src/services/workspace-snapshot.ts` | PR path using `createWorktreeOnRemoteBranch`; error handling |
| `src/services/agent-workspace.service.ts` | Uses `createWorktree` only |
| `src/utils/__tests__/git-worktree.test.ts` | Unit tests for `createWorktreeOnRemoteBranch` |
