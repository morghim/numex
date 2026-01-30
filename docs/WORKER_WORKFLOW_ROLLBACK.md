# Worker and Workflow Rollback Guide
# دليل التراجع عن تغييرات Worker و Workflow

## Overview / نظرة عامة

This guide explains how to **revert** worker and workflow code changes and deployments safely. Use it when a new worker/workflow release causes issues and you need to roll back to a previous version.

---

## Table of Contents

1. [Code rollback (Git)](#1-code-rollback-git)
2. [Deployment rollback](#2-deployment-rollback)
3. [Running workflows and in-flight work](#3-running-workflows-and-in-flight-work)
4. [Best practices and caveats](#4-best-practices-and-caveats)

---

## 1. Code rollback (Git)

### Option A: Revert a specific commit

Use when you want to undo one or more commits without rewriting history (safe for shared branches).

```bash
# Find the commit to revert (e.g. worker or workflow change)
git log --oneline -20

# Revert the commit (creates a new commit that undoes the change)
git revert <commit-hash> --no-edit

# Example: revert last commit
git revert HEAD --no-edit

# Push the revert (after testing locally)
git push origin <branch-name>
```

### Option B: Checkout a previous revision (discard local changes)

Use when you want the repo to match a previous state exactly. **Warning**: uncommitted changes are lost.

```bash
# See recent tags or commits
git log --oneline -10
git tag -l

# Checkout a specific commit or tag (detached HEAD)
git checkout <commit-hash-or-tag>

# Or checkout a branch that points to the good version
git checkout main
git pull origin main
```

### Option C: Reset branch to a previous commit (destructive)

Use only on a **personal or feature branch** that has not been pushed, or when you intend to force-push.

```bash
# Soft reset: keep changes in working tree
git reset --soft <commit-hash>

# Hard reset: discard all changes after that commit
git reset --hard <commit-hash>

# If already pushed, force push (coordinate with team)
# git push --force-with-lease origin <branch-name>
```

### Key files to consider when rolling back worker/workflow logic

| Area              | Main paths |
|-------------------|------------|
| Worker entry      | `src/temporal/workers/main.worker.ts` |
| Workflows         | `src/temporal/workflows/*.workflow.ts` |
| Activities        | `src/temporal/activities/*.activities.ts` |
| Worker config     | `config/temporal.config.ts`, `package.json` (e.g. `worker` script) |
| Deployment        | `Dockerfile.worker`, `services/temporal-worker*.service` |

After reverting code, **rebuild and redeploy** using the steps in [Deployment rollback](#2-deployment-rollback).

---

## 2. Deployment rollback

How you roll back the **deployed** worker depends on how workers are run (bare metal with systemd, or Docker).

### A. Workers run with systemd (bare metal)

Workers use the code in the project directory. Rollback = revert code in that directory, then restart workers.

```bash
# 1. Revert code (see Code rollback above), e.g.:
cd /home/github/opencode-github-bridge   # or your project path
git fetch origin
git checkout <previous-tag-or-commit>
# or: git revert <bad-commit> && git pull

# 2. Reinstall dependencies if package.json changed
npm ci

# 3. Rebuild if TypeScript
npm run build

# 4. Restart all worker instances
./scripts/scale-workers.sh restart

# Or restart manually
sudo systemctl restart temporal-worker@1.service
sudo systemctl restart temporal-worker@2.service
# ... for each instance
```

Using the scale script (see [TEMPORAL_WORKER_SCALING.md](./TEMPORAL_WORKER_SCALING.md)):

```bash
# Restart N workers (default 3)
./scripts/scale-workers.sh restart

# Or: stop then start
./scripts/scale-workers.sh stop
./scripts/scale-workers.sh start 3
```

### B. Workers run with Docker

Two common approaches:

**Option 1: Rebuild from reverted code**

```bash
# 1. Revert code in the repo (see Code rollback above)
git checkout <previous-commit-or-tag>

# 2. Rebuild the worker image and restart
docker compose build temporal-worker --no-cache
docker compose up -d temporal-worker

# 3. Verify
docker compose logs -f temporal-worker --tail 50
```

**Option 2: Use a previous image tag (if you tag images)**

If you tag worker images when releasing (e.g. `myorg/worker:v1.2.0`):

```bash
# 1. Edit docker-compose.yml or .env to use the previous image, e.g.:
#    image: myorg/opencode-worker:v1.1.0

# 2. Pull and start
docker compose pull temporal-worker
docker compose up -d temporal-worker
```

After rollback, confirm workers are polling and workflows are processed (logs, Temporal UI, or your own checks).

---

## 3. Running workflows and in-flight work

### Existing workflow runs

- **Temporal** keeps workflow history on the server. When you roll back **worker code** and restart workers:
  - **Already running workflows** may keep running: they are executed by workers that have already loaded the **old** code until those workers are stopped. After restart, **new** worker processes load the **reverted** code.
  - So: restarting workers after a code revert switches execution to the reverted (old) code; in-flight tasks will complete or fail under the code that was running at the time (old or new depending on timing).

### Cancelling workflows (optional)

If you need to **stop** running workflows (e.g. they are stuck or you don’t want them to continue with the bad version):

- Use **Temporal Web UI** or **tctl/temporal CLI**: find the workflow by Workflow ID and cancel it.
- Or use the **Node SDK** in a small script: get a client, then `workflowHandle.cancel()`.

Cancelling is **optional**; rollback does not require it. Let workflows finish or cancel them depending on your policy.

### Workflow and activity versioning (Temporal)

- **Workflow code**: Changing workflow code (signatures, steps, or behavior) can break **in-flight** or **replayed** runs if history is incompatible. For risky changes, use [Temporal workflow versioning](https://docs.temporal.io/workflows#versioning) so old executions keep using the old version.
- **Activity code**: Activity implementations can often be changed without versioning, but **changing activity names or signatures** in the worker registration can break workflows that call them. When rolling back, ensure reverted worker code registers the **same** activity names and signatures as the workflows expect.

When you roll back, you are restoring the previous worker/workflow/activity code; that usually restores compatibility with workflows that were started under that version.

---

## 4. Best practices and caveats

### Before rolling back

- **Identify the bad commit or tag** (e.g. last known good release).
- **Note current worker count** and how they are started (systemd vs Docker) so you can restore the same topology.
- If using Docker, **tag images** on release so you can revert by image tag without rebuilding from an old commit.

### When reverting code

- Prefer **`git revert`** on shared branches so history is preserved and others don’t need to force-pull.
- After revert, run **tests** and a quick **smoke check** (e.g. start one workflow and confirm it completes).

### After redeploying workers

- Watch **worker logs** for errors (e.g. `docker compose logs -f temporal-worker` or `journalctl -u temporal-worker@1 -f`).
- Check **Temporal UI** (or CLI) that tasks are being processed and that workflows complete as expected.
- If you use **multiple worker instances**, restart all of them so no instance is still running the bad code.

### Reducing rollback need

- Use **workflow versioning** for non-backward-compatible workflow changes.
- Keep **activity names and signatures** stable or versioned when possible.
- Run **integration tests** and a **staging** deployment before production.
- **Tag releases** (and Docker images) so “last good” version is clearly defined.

---

## Quick reference

| Goal                     | Action |
|--------------------------|--------|
| Undo last commit (safe)  | `git revert HEAD --no-edit` then rebuild and restart workers |
| Use previous release     | `git checkout <tag>` (or previous image tag in Docker), rebuild/restart |
| Restart workers (systemd)| `./scripts/scale-workers.sh restart` or `systemctl restart temporal-worker@*.service` |
| Restart workers (Docker) | `docker compose up -d --build temporal-worker` (after reverting code) |
| Stop running workflows   | Temporal UI or CLI: cancel by Workflow ID |

---

## Related docs

- [TEMPORAL_WORKER_SCALING.md](./TEMPORAL_WORKER_SCALING.md) – Scale and manage worker instances (systemd).
- [DOCKER_WORKER_SETUP.md](./DOCKER_WORKER_SETUP.md) – Run the worker in Docker.
- [PRODUCTION_DEPLOYMENT.md](./PRODUCTION_DEPLOYMENT.md) – Full production deployment.
- [TEMPORAL_WORKER_FIX.md](./TEMPORAL_WORKER_FIX.md) – Common worker issues (e.g. DB/migrations).
