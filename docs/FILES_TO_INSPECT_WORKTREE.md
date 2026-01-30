# Files to Inspect – Worktree & Remote Branch Flow

Table of the 5 relevant files for the git worktree / remote-branch existence check and related behavior.

| File | Path | Role | Key exports / functions | Relevance |
|------|------|------|-------------------------|-----------|
| **git-worktree.ts** | `src/utils/git-worktree.ts` | Core git worktree utilities | `createWorktree`, `createWorktreeOnRemoteBranch`, `removeWorktree`, `worktreeExists`, `sanitizeBranchName`, `generateSnapshotBranchName`, `generateAgentBranchName`, `listWorktrees` | **Main implementation**: `createWorktreeOnRemoteBranch` contains the remote-branch existence check via `git ls-remote` and throws when the branch is missing; also validates `remoteBranch` parsing (non-empty remote/branch). `createWorktree` supports optional `requireExistingBranch` (5th param, default `false`); when true, throws if branch does not exist locally or on origin. |
| **shell.ts** | `src/utils/shell.ts` | Shell execution and escaping | `execCommand`, `escapeShell` | Used by `git-worktree.ts` for all git commands. `escapeShell` ensures branch names (including those with slashes) are safely passed to the shell. Unit tests mock `execCommand` to test remote-branch missing vs exists without running real git. |
| **workspace-snapshot.ts** | `src/services/workspace-snapshot.ts` | Snapshot workspaces (including PR checkout) | `WorkspaceSnapshotService`, `createPRSnapshot`, `createSnapshot`, `createTempSnapshot`, `renameSnapshot`, `cleanup` | **PR path**: `createPRSnapshot` calls `createWorktreeOnRemoteBranch` for the optimized PR branch checkout. Error handling ensures “branch does not exist on remote” is **not** treated as “already checked out”; fallback (base branch + checkout) only runs for `BRANCH_ALREADY_CHECKED_OUT` / “already checked out”. |
| **agent-workspace.service.ts** | `src/services/agent-workspace.service.ts` | Agent-specific workspace snapshots | `AgentWorkspaceService`, `createAgentWorkspace`, `cleanupAgentWorkspace`, `getAgentWorkspace`, `listAgentWorkspaces` | Uses **`createWorktree` only** (no `createWorktreeOnRemoteBranch`). Creates worktrees from base branch with `generateAgentBranchName`; no remote-branch existence check involved. |
| **git-worktree.test.ts** | `src/utils/__tests__/git-worktree.test.ts` | Unit tests for git worktree utils | Tests for `sanitizeBranchName`, `generateSnapshotBranchName`, `generateAgentBranchName`, `createWorktree`, `createWorktreeOnRemoteBranch` | **Test coverage**: `createWorktreeOnRemoteBranch` — remote branch missing (ls-remote empty) → throw with clear message; remote branch exists (ls-remote returns ref) → no throw from check; malformed `remoteBranch` (empty, whitespace, no branch part, empty remote); branch names with slashes; rethrows ls-remote errors (e.g. network) instead of masking as “branch missing”. |

## Network / auth

`git ls-remote` in `createWorktreeOnRemoteBranch` uses the **same remote** (`remoteName`) and **same repo** (`baseRepoPath`) as the later `git fetch`. Auth and network requirements are therefore **unchanged**: no extra credentials, URL config, or network setup are needed beyond what fetch already requires.

## Summary

- **git-worktree.ts**: Implements the remote-branch check and validation; all git invocations go through **shell.ts**.
- **workspace-snapshot.ts**: Only service that uses `createWorktreeOnRemoteBranch` (PR path); must not treat “branch does not exist on remote” as “already checked out”.
- **agent-workspace.service.ts**: Uses only `createWorktree`; no changes required for the remote-branch check.
- **git-worktree.test.ts**: Includes tests for `requireExistingBranch` in `createWorktree`.

See **`docs/CREATE_WORKTREE_STRICT_MODE.md`** for full documentation of the optional strict mode (`requireExistingBranch`).
