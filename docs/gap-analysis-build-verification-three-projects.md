# Gap Analysis: Build Verification vs Current Workflow

**Scope:** numex, numrh-platform, taxi-platform (under `/workspaces` in temporal-worker).  
**Purpose:** Compare the correct way to verify “build not broken” for each project with how the current workflow runs verification, and list gaps (no code changes).

---

## 1. numex

### Correct way to verify build

- **Root:** `/workspaces/numex` has a single `package.json` at repo root.
- **Package manager:** Both `package-lock.json` and `yarn.lock` exist; strategy picks **npm** (pnpm-lock.yaml > package-lock.json > yarn).
- **Commands that mean “build not broken”:**
  - **Build:** `npm run build` → `tsc`
  - **Lint:** `npm run lint` → `eslint .`
  - **Test:** `npm run test` / `npm run test:run` → `vitest` / `vitest run`
- **Optional:** `lint:zero-warnings`; typecheck is covered by `tsc` in build.

### Current workflow behavior

- **Detection:** `detectBuildStrategy(/workspaces/numex)` finds **Node** (root `package.json`).
- **Verify-fix loop:** Uses `runBuildChecksActivity(workspacePath, mode: 'tests-full')` and `runLintActivity(workspacePath)` at repo root. Build = strategy’s `buildCommand` (tsc), then test (vitest), then lint (strategy or fallback).
- **Effective path:** Repo root has a strategy, so `getEffectiveWorkspacePathActivity` returns root; no subdir used.

### Gaps (numex)

1. **Package manager ambiguity**  
   Repo has both `package-lock.json` and `yarn.lock`. The Node strategy uses lockfile order (pnpm > npm > yarn), so **npm** is used. If the team’s canonical way to verify is **yarn** (e.g. in CI or docs), the workflow may run different install/scripts and produce different results.

2. **No explicit “typecheck only” option**  
   The workflow uses “build” (tsc) + test + lint. If the project wants a fast “typecheck only” gate (e.g. `tsc --noEmit` or a `typecheck` script), the current flow does not support that as a distinct step; it’s bundled into build.

3. **Minor: lint script name**  
   Repo has both `lint` and `lint:zero-warnings`. Strategy uses `lint`; if the project standard is `lint:zero-warnings`, the workflow does not use it unless the strategy or config is extended to prefer it.

---

## 2. numrh-platform

### Correct way to verify build

- **Effective root:** The Node/pnpm monorepo root is **`/workspaces/numrh-platform/apps`**, not the repo root. Root `package.json` is at `apps/package.json`; repo root has **no** `package.json`.
- **Package manager:** `apps/package.json` declares `"packageManager": "pnpm@10.30.1+..."`; all app scripts use **pnpm** and `pnpm --dir <app> run ...`.
- **Canonical verification (from `apps/`):**
  - **Typecheck:** `pnpm run typecheck` (runs type-check in customer-portal, platform-api, platform-dashboard, plugin-service, tenant-service).
  - **Lint:** `pnpm run lint` (lint per app in sequence).
  - **Build:** `pnpm run build` (prebuild then build per app: customer-portal, platform-api, platform-dashboard, plugin-service, tenant-service).
  - **Tests:** `pnpm run test:unit` (test per app).
  - **Single CI gate:** `pnpm run ci` = lint + typecheck + test:unit.
- **Project hint:** `.typecheck-command` at repo root contains `yarn typecheck`, but the real scripts live under `apps/` and use **pnpm**; the canonical entry point is `apps/` with pnpm.
- **Dependency order:** Build order matters (e.g. shared packages in `pacakges/` may need to be built or available). The `apps/` scripts orchestrate this via `pnpm --dir ...`.

### Current workflow behavior

- **Detection at repo root:** `detectBuildStrategy(/workspaces/numrh-platform)` finds **no** strategy (no root `package.json`).
- **runSmartBuildCheckActivity:** Because there is no strategy at root, it uses **“no strategy at root”** branch: calls `discoverPackageJsonDirs(workspacePath)` which returns **all** directories that contain a `package.json` (excluding `node_modules`, up to maxDepth 4). That list includes:
  - `opencode-github-bridge`, `pacakges/*`, `apps`, `apps/ai-service`, `apps/customer-portal`, `apps/platform-api`, `apps/platform-dashboard`, `apps/plugin-service`, `apps/tenant-service`, `apps/portal`, etc.
- **Build behavior:** For each such subdir (or “affected” subset), the workflow runs that subdir’s **strategy build/test** (e.g. `pnpm run build` in `apps/ai-service`, then `apps/customer-portal`, etc.). When it hits **`apps`**, it runs `pnpm run build` from `apps/`, which is the full orchestrated build — but it also runs build in **each** `apps/<app>` and in **opencode-github-bridge** and **pacakges/***. So:
  - Build order is **alphabetical/sorted**, not the project’s intended order (e.g. shared packages first, then apps).
  - **opencode-github-bridge** is a separate clone/copy and may not be the intended build target.
  - Multiple builds of the same logical unit (e.g. building both `apps` and `apps/platform-api`) can duplicate work or conflict.
- **Verify-fix loop (runBuildChecksActivity + runLintActivity):** Uses `getEffectiveWorkspacePathActivity(agentWorkspacePath)`. With no strategy at root, it picks **one** subdir: either the “first affected” by changed files, or the **first** in the sorted list from `discoverPackageJsonDirs`. That first subdir is typically **`opencode-github-bridge`** (alphabetically before `apps`). So build and lint run in **opencode-github-bridge**, not in **apps/**.
- **Lint at repo root:** If build/lint were run at repo root, `detectBuildStrategy` is null, so lint fallback (yarn/npm/eslint) runs at root where there is no `package.json` → **lint fails or is wrong**.

### Gaps (numrh-platform)

1. **Wrong effective build root**  
   The project’s single canonical build root is **`apps/`**. The workflow has no notion of “prefer this subdir as build root.” So:
   - **Verify-fix loop** often uses **`opencode-github-bridge`** (or another first subdir) as `effectiveWorkspacePath`, so verification runs in the wrong directory and does not reflect the real product (numrh platform apps).

2. **No support for “apps as root”**  
   There is no workspace-level config (e.g. in opencode.json or automation config) to say “for this workspace, run build/lint/test from `apps/`.” Everything is derived from “first subdir with package.json” or “affected subdirs,” which does not match the repo layout.

3. **Typecheck vs build**  
   The project’s primary check is **typecheck** (see `.typecheck-command` and `pnpm run ci`). The workflow emphasizes **build** (compile) then test then lint. For numrh, **typecheck** (`pnpm run typecheck` from `apps/`) is the main gate; the current flow does not use this as the primary verification step and may not run it in the right place.

4. **Monorepo order and scope**  
   When runSmartBuildCheckActivity builds “all subdirs with package.json,” it does not:
   - Restrict to **apps/** (and optionally shared packages) only.
   - Respect the **pnpm --dir** orchestration order and prebuild steps defined in `apps/package.json`.
   - Avoid building **opencode-github-bridge** or other non-product dirs.

5. **Lint and test at wrong path**  
   Lint and test in the verify-fix loop run in whatever `effectiveWorkspacePath` is (e.g. opencode-github-bridge). They do not run `pnpm run lint` / `pnpm run test:unit` from **apps/**.

6. **Corepack / pnpm version**  
   The real root for Node/pnpm is `apps/`, which has `packageManager` and uses pnpm. The workflow never runs from `apps/`, so Corepack/pnpm version alignment is not applied where the project expects it.

---

## 3. taxi-platform

### Correct way to verify build

- **Stack:** **Laravel (PHP 8.2)** + frontend assets (Laravel Mix). Root has both `composer.json` and `package.json`.
- **PHP:**
  - **Dependencies:** `composer install`
  - **Tests:** `vendor/bin/phpunit` or `./vendor/bin/phpunit` (phpunit.xml present).
  - **Lint/format:** Laravel Pint, PHPStan, or similar (not in composer scripts; optional).
- **Frontend (optional for “build not broken”):**
  - **Build:** `npm run production` → `mix --production` (assets).
- **Correct verification:** At least `composer install` + **PHPUnit**; optionally asset build and lint if the team requires them.

### Current workflow behavior

- **Strategy detection order:** Flutter → **PHP (Composer)** → Node → Make. So **PHP is detected first** because `composer.json` exists at root.
- **PHP Composer strategy:**  
  - `buildCommand()` returns **null** (no compile step).  
  - `testCommand()` returns **null** (caller is expected to resolve phpunit/artisan test).  
  - `lintCommand()` returns **null**.
- **runBuildChecksActivity:** Build step is skipped (no build command). Test step is skipped (no test command). So **no build and no test** are run for taxi-platform when the PHP strategy is used.
- **runLintActivity:** Strategy has no lint command; for non-Node strategies the code **skips** the Node-only fallback (yarn/npm/eslint). So **lint is skipped** for PHP.
- **runSmartBuildCheckActivity:** Same strategy; at root, `detectBuildStrategy` returns PHP; `project.isMonorepo` is false; it runs `runFullBuildFallback`, which still uses the same strategy → **no build/test commands**.
- **Result:** For taxi-platform, the workflow effectively **does not run any verification**: no PHPUnit, no composer install as part of a “check” step, no frontend build, no PHP lint.

### Gaps (taxi-platform)

1. **PHP projects get no automated verification**  
   The PHP Composer strategy returns null for build, test, and lint. The activities do not implement a PHP-specific path (e.g. `composer install` + `vendor/bin/phpunit`). So the verify-fix loop and build-and-fix flow **never run tests or build** for taxi-platform.

2. **No PHPUnit in workflow**  
   The correct way to ensure “build not broken” for this repo includes running **PHPUnit**. The workflow does not run it at all.

3. **No composer install in verification path**  
   `ensureDependencies` can run `composer install` when the PHP strategy is used, but the “build check” itself does not run a second time or a dedicated verify step; and with no build/test commands, the only dependency install is not tied to a failing “verification” step. So the workflow does not mirror “install then test.”

4. **Frontend build ignored**  
   The repo has `package.json` with `npm run production` (Laravel Mix). Because PHP is detected first, the Node frontend is never used for verification. If “build not broken” should include asset build, that is currently missing.

5. **Mixed PHP + Node**  
   There is no support for “run both PHP and Node verification” (e.g. composer + phpunit **and** npm run production / lint). One strategy wins (PHP), and the other is ignored.

---

## Summary table

| Project         | Correct verification (conceptually)                    | Current workflow behavior                                      | Main gaps                                                                 |
|----------------|---------------------------------------------------------|----------------------------------------------------------------|---------------------------------------------------------------------------|
| **numex**      | npm/yarn build + lint + test at repo root               | Node at root; build + test + lint at root                      | PM ambiguity (npm vs yarn); no typecheck-only option; lint script variant |
| **numrh-platform** | pnpm in **apps/**: typecheck, lint, build, test:unit   | No strategy at root; effective path = first subdir (e.g. opencode-github-bridge); builds many subdirs in sorted order | Wrong effective root; no “apps as root”; typecheck not primary; wrong scope/order; lint/test in wrong dir |
| **taxi-platform**  | composer install + PHPUnit; optionally mix + PHP lint   | PHP strategy: build/test/lint all null → **no verification**  | No PHPUnit; no PHP verification path; frontend build ignored; no PHP+Node combined |

---

## Cross-cutting gaps

1. **No per-workspace “build root” or “verify command”**  
   There is no config (e.g. in opencode.json or workspace automation) to define “run build/lint/test from this subdir” or “use this script as the verify gate.” So repos like numrh-platform cannot declare `apps/` as the canonical path.

2. **Strategy order and single-strategy assumption**  
   When both PHP and Node exist (e.g. taxi-platform), only one strategy is used. There is no “multi-strategy” or “run PHP then Node” verification.

3. **Effective path = first subdir when no root strategy**  
   `getEffectiveWorkspacePathActivity` picks the first (affected or alphabetical) subdir with `package.json`. That is not aligned with repos that have a single logical root (e.g. numrh’s `apps/`) or that should skip certain dirs (e.g. opencode-github-bridge).

4. **PHP strategy has no test/build/lint commands**  
   The Composer strategy explicitly returns null for build, test, and lint; callers do not substitute PHPUnit or composer scripts. So all PHP-only or PHP-first repos get zero automated verification in the current workflow.

This document is analysis only; no code changes were made.
