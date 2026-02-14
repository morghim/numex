# Refactor Workflow

For refactor work (e.g. clean code, DRY, readability):

1. **Feature branch**  
   Work on a dedicated branch (e.g. `refactor/89-dry-clean-code` or `issue-89-*`).  
   Do not push refactor commits directly to `main` / default.

2. **Small commits**  
   Use small, reviewable commits: one logical change per commit (e.g. one file or one extracted helper).  
   Prefer conventional commits with scope: `refactor(workflows): ...`, `refactor(types): ...`.

3. **Rollback**  
   If a change causes issues, roll back with:
   - `git revert <commit-hash>` to revert a single commit, or  
   - `git revert <older>..<newer>` to revert a range (older exclusive, newer inclusive).  
   Then run tests and push the revert commit.

This keeps history clear and makes it easy to revert only the problematic change.
