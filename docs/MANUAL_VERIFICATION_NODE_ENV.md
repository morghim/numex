# Manual verification: NODE_ENV=development and devDependencies (Issue #96)

## Automated integration test

Run the integration test that confirms `npm install` with `NODE_ENV=development` installs devDependencies:

```bash
npm run test:run -- src/temporal/activities/__tests__/install-devdeps.integration.test.ts
```

## Manual: run install and confirm devDependencies (no full workflow)

Create a workspace and run the same install path the app uses; confirm devDependencies are present:

```bash
npm run verify:install-devdeps
```

This script creates a temp directory with a `package.json` that has devDependencies, runs `npm install` with `NODE_ENV=development` (same env as `ensureDependencies` / `installDependencies`), and checks that a devDependency is present. Exit code 0 = success.

## Manual verification (full workflow)

To confirm devDependencies are installed when the agent runs in a workspace:

1. **Run a workflow** that runs the agent in a workspace and triggers dependency install, for example:
   - Implement / agent workflow (creates workspace and runs `installDependencies` via agent-workspace or workspace-snapshot), or
   - Build checks workflow (runs `ensureDependencies` in `build.activities.ts`).

2. **Locate the workspace path** used by that run (e.g. from worker logs, snapshot path, or agent workspace root).

3. **In that workspace directory**, verify devDependencies are present:
   - If the project has `devDependencies` in `package.json`, check that corresponding packages exist under `node_modules/`, e.g.:
     - `ls node_modules/typescript` (or another devDependency from the project’s package.json).

4. **Optional**: Run `npm install` again in the same workspace with `NODE_ENV=development` and confirm no devDependencies are removed; or run with `NODE_ENV=production` in a copy of the workspace and confirm devDependencies are not installed there.

The install path used by the app passes `env: { ...process.env, NODE_ENV: 'development' }` so npm installs devDependencies; this doc and the integration test above verify that behavior.
