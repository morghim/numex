# Refactor Workflow

For refactor work (e.g. clean code, DRY, readability):

1. **Feature branch**  
   Work on a dedicated branch (e.g. `refactor/89-dry-clean-code` or `issue-89-*`).  
   Do not push refactor commits directly to `main` / default.

2. **Small commits**  
   Use small, reviewable commits: one logical change per commit (e.g. one file or one extracted helper).  
   Prefer conventional commits with scope: `refactor(workflows): ...`, `refactor(types): ...`.

3. **Regression: run the existing test suite after each change**  
   After each change (or before pushing), run the full suite and type-check to catch regressions:
   - **Run tests:** `npm run test:run` (or `npx vitest run`).
   - **Call out these areas:** **workflow** tests (`src/temporal/workflows/__tests__/`), **activities** (`src/temporal/activities/__tests__/`), **learning-loop** (`learning-loop.service.test.ts`), **github-cli** (`github-cli.service.test.ts`), **webhook** (`npm run test:webhook` or `--testPathPattern=webhook`).
   - **Keep behavior unchanged;** ensure **`tsc` still passes** (`npm run build` or `npx tsc --noEmit`).

4. **Rollback**  
   If a change causes issues, roll back with:
   - `git revert <commit-hash>` to revert a single commit, or  
   - `git revert <older>..<newer>` to revert a range (older exclusive, newer inclusive).  
   Then run tests and push the revert commit.

This keeps history clear and makes it easy to revert only the problematic change.
