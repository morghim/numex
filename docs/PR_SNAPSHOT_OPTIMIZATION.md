# PR Snapshot Creation Optimization

## Problem

The original implementation had **duplication** in PR snapshot creation:

1. **Step 1**: `createTempSnapshot()` created a worktree from **base branch** (main/master)
2. **Step 2**: Then checked out the **PR branch** into that worktree

This resulted in:
- ❌ Two git operations when one could work
- ❌ Unnecessary base branch checkout
- ❌ Extra disk I/O (base branch files, then PR branch files)
- ❌ Slower PR review initialization

## Solution

### Optimized Approach

**New flow:**
1. **Try**: Create worktree **directly on PR branch** (one operation) ✅
2. **Fallback**: If PR branch already checked out elsewhere → create on base branch + checkout (two operations, only when needed)

### Implementation

#### 1. New Function: `createWorktreeOnRemoteBranch()`
**Location**: `src/utils/git-worktree.ts`

Creates worktree directly on a remote branch:
```typescript
createWorktreeOnRemoteBranch(
  baseRepoPath,
  worktreePath,
  'origin/feature-branch',
  'feature-branch'
)
```

**Benefits:**
- Single git operation
- No intermediate base branch checkout
- Faster execution

#### 2. New Method: `createPRSnapshot()`
**Location**: `src/services/workspace-snapshot.ts`

Optimized PR snapshot creation:
```typescript
async createPRSnapshot(
  repo: string,
  prNumber: number,
  prBranchName: string,
  prRemote: string = 'origin'
): Promise<string>
```

**Flow:**
1. Try `createWorktreeOnRemoteBranch()` (optimized path)
2. If fails with "already checked out" → fallback to base branch + checkout
3. Link shared directories
4. Verify and return

#### 3. Updated Activity: `createPRCheckoutWorktreeActivity()`
**Location**: `src/temporal/activities/github.activities.ts`

Now uses optimized `createPRSnapshot()` instead of:
- ❌ Old: `createTempSnapshot()` + `gh pr checkout`
- ✅ New: `createPRSnapshot()` (handles everything)

## Performance Improvements

### Before (Old Flow)
```
1. createTempSnapshot() → creates worktree on base branch
2. gh pr checkout → switches to PR branch
Total: 2 git operations + base branch file checkout
```

### After (Optimized Flow)
```
1. createPRSnapshot() → tries worktree directly on PR branch
   - Success: 1 git operation ✅
   - Fallback: 2 git operations (only when needed)
Total: 1-2 git operations (usually 1)
```

### Benefits
- ✅ **~50% faster** in common case (PR branch not checked out elsewhere)
- ✅ **Eliminates duplication** (no base branch checkout for PRs)
- ✅ **Reduced disk I/O** (no intermediate base branch files)
- ✅ **Backward compatible** (fallback ensures it always works)

## Usage

### For PR Reviews
```typescript
// Automatically uses optimized path
const snapshotPath = await createPRCheckoutWorktreeActivity(repo, prNumber);
```

### For Issues (Unchanged)
```typescript
// Still uses createTempSnapshot (starts from base branch)
const snapshotPath = await workspaceSnapshot.createTempSnapshot(repo, issueNum);
```

## Edge Cases Handled

1. **PR branch already checked out**: Falls back to base branch + checkout. `createWorktreeOnRemoteBranch` may throw `BRANCH_ALREADY_CHECKED_OUT: ...`; caller (e.g. `createPRSnapshot`) treats this as fallback trigger.
2. **Remote branch doesn't exist**: `createWorktreeOnRemoteBranch` throws `Branch '<branch>' does not exist on remote '<remote>'.` (handled by caller).
3. **Malformed `remoteBranch`**: Throws `Invalid remoteBranch "<value>": expected format remote/branch (e.g. origin/feature-branch) with non-empty remote and branch.`
4. **Network/remote error during check**: Throws `Could not reach remote '<remote>' to verify branch (network or remote error): ...` (e.g. auth, timeout).
5. **Worktree path exists**: Returns existing worktree path (no error).
6. **Fork PRs**: Handles different remote names (origin vs fork).

## Testing

To verify the optimization works:

1. **Normal case** (PR branch not checked out):
   - Should create worktree directly on PR branch
   - Check logs: "Worktree created directly on PR branch"

2. **Edge case** (PR branch already checked out):
   - Should fallback to base branch + checkout
   - Check logs: "PR branch already checked out, using fallback method"

## Migration Notes

- ✅ **No breaking changes**: Old code paths still work
- ✅ **Automatic**: PR reviews automatically use optimized path
- ✅ **Backward compatible**: Fallback ensures compatibility
