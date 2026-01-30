# createWorktree Strict Mode

Optional **strict mode** for `createWorktree` in `src/utils/git-worktree.ts`: when enabled, the function only creates a worktree for a **branch that already exists** (locally or on `origin`). It does **not** create a new branch from a base branch.

---

## Summary

| Aspect | Default (`requireExistingBranch: false`) | Strict mode (`requireExistingBranch: true`) |
|--------|------------------------------------------|---------------------------------------------|
| Branch exists locally | Creates worktree on that branch | Creates worktree on that branch |
| Branch exists on origin only | Creates worktree (creates local branch from `origin/<branch>`) | Creates worktree (creates local branch from `origin/<branch>`) |
| Branch does not exist | **Creates new branch** from base (e.g. `main`) and worktree | **Throws** with clear error: `Branch '<branch>' does not exist locally or on origin.` |

Strict mode is **opt-in**; default remains `false` so existing callers keep current behavior.

---

## API

```ts
createWorktree(
  baseRepoPath: string,
  worktreePath: string,
  branchName: string,
  baseBranch?: string,
  requireExistingBranch: boolean = false  // optional; default false
): Promise<void>
```

- **`requireExistingBranch`** (5th parameter):  
  - `false` (default): branch may be created from `baseBranch` if it does not exist.  
  - `true`: throw if `branchName` does not exist locally or on `origin`; never create a new branch.

---

## When to use strict mode

- You need a worktree **only** for an existing branch (e.g. a PR branch that must already exist on the remote).
- You want to **fail fast** with a clear error instead of silently creating a new branch from a base.
- You are building flows that assume the branch name refers to an existing ref (local or `origin`).

Current codebase:

- **`createWorktree`** is used without strict mode in `workspace-snapshot.ts` and `agent-workspace.service.ts` (they create new branches when needed).
- **`createWorktreeOnRemoteBranch`** is used for PR checkout and already enforces “branch must exist on remote” via `git ls-remote`; it is the preferred path when the branch is specified as `remote/branch` (e.g. `origin/feature-branch`).

---

## Behavior in code

1. **When `requireExistingBranch` is true**
   - After resolving the base branch and before creating the worktree, the code checks:
     - `refs/heads/<branchName>` (local branch), then
     - `refs/remotes/origin/<branchName>` (origin).
   - If neither exists, it throws:  
     `Branch '<branchName>' does not exist locally or on origin.`
   - If the branch exists only on origin, the worktree is created from `origin/<branchName>` (no base-branch creation).

2. **When `requireExistingBranch` is false**
   - If the branch does not exist, a new branch is created from the base branch (or `origin/<baseBranch>`), and the worktree is created on that new branch. No throw.

3. **When the worktree path already exists**
   - If the path is already a valid worktree, the function returns early and does not run the branch-existence check (so strict mode does not throw in that case).

---

## Errors and optional parameters

- **Optional parameter**: `requireExistingBranch` (5th argument to `createWorktree`); default `false`.
- **Error when strict and branch missing**: `Branch '<branchName>' does not exist locally or on origin.`
- For all errors and optional parameters of `createWorktree` and `createWorktreeOnRemoteBranch`, see **`docs/API_REFERENCE.md`** → “Git worktree utilities” → “Errors thrown by git-worktree”.

## References

- Implementation: `src/utils/git-worktree.ts` — `createWorktree`
- Tests: `src/utils/__tests__/git-worktree.test.ts` — `describe('createWorktree (requireExistingBranch)', ...)`
- Risks and API design: `docs/GIT_WORKTREE_RISKS_AND_MITIGATIONS.md`
- File overview: `docs/FILES_TO_INSPECT_WORKTREE.md`
- API and errors: `docs/API_REFERENCE.md` (Git worktree utilities)
