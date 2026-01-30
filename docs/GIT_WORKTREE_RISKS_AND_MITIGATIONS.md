# Git Worktree: Risks and Mitigations

Risks associated with the remote-branch existence check (`git ls-remote`) and optional `createWorktree` API, with short mitigations.

---

## 1. Extra network call

**Risk:** `ls-remote` adds one extra round-trip to the remote before `fetch`. This increases latency and dependency on network availability.

**Mitigation:** Single lightweight call; uses the same remote and auth as the subsequent `fetch` (no extra credentials or config). Trade-off accepted for clear “branch missing” errors and to avoid a failed fetch when the branch does not exist. If needed, callers can add timeouts via the execution layer.

---

## 2. Branch names with slashes

**Risk:** Branches like `feature/sub-branch` could be misparsed or passed unsafely to the shell if we split only on the first `/` or forget to escape.

**Mitigation:** Branch name is taken as `remoteParts.slice(1).join('/')`, so the full branch name (including slashes) is preserved. The ref queried is `refs/heads/${branchName}`. All shell arguments use `escapeShell()` so slashes and special characters are safe. Unit tests cover `origin/feature/sub-branch`.

---

## 3. Distinguishing “branch missing” vs “network/remote error”

**Risk:** If we treat any `ls-remote` failure as “branch missing”, we would hide real network, auth, or “remote not found” errors and confuse users.

**Mitigation:** “Branch missing” is only when `ls-remote` **succeeds** (no throw) but stdout contains no line matching `refs/heads/<branch>`. Any thrown error from `ls-remote` (network, auth, remote not found, timeout) is **not** treated as branch missing; it is rethrown with a wrapper: `Could not reach remote '<remote>' to verify branch (network or remote error): <original message>`. So branch-missing vs network/remote is explicit in both behavior and error text.

---

## 4. Optional API change (`createWorktree`)

**Risk:** Adding `requireExistingBranch` to `createWorktree` could break existing callers or change semantics.

**Mitigation:** New parameter is **opt-in**, default `false`. Existing callers keep current behavior. JSDoc and docs describe the option; no change required at call sites unless strict “existing branch only” behavior is desired.

---

## References

- Implementation: `src/utils/git-worktree.ts` (`createWorktreeOnRemoteBranch`, `createWorktree`)
- Tests: `src/utils/__tests__/git-worktree.test.ts`
- Summary: `docs/GIT_WORKTREE_SIX_ACTIONABLE_ITEMS.md`, `docs/FILES_TO_INSPECT_WORKTREE.md`
- **Strict mode**: `docs/CREATE_WORKTREE_STRICT_MODE.md` — when and how to use `requireExistingBranch` in `createWorktree`.
