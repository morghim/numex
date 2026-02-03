# Quick Reference / مرجع سريع
# OpenCode GitHub Bridge

## Common Commands / الأوامر الشائعة

### GitHub Mention Commands / أوامر المنشن في GitHub

Use these in **Issue/PR comments** by mentioning the bot: `@numrh-saas`.

- **`@numrh-saas /continue`**: Resume existing session for this repo+issue (if available) and continue with any extra instructions. If no session exists, starts the workflow for the issue.
- **`@numrh-saas /check`**: Runs a safe allowlist check in the snapshot workspace (default: `yarn build`).
- **`@numrh-saas /tests`**: Runs safe checks by default (default: `yarn build`). Add the keyword `full` to also run `yarn test`.
- **`@numrh-saas /refactor`**: Asks the agent to refactor/improve code quality in the snapshot workspace, then runs `/check`.

Idempotency / منع التكرار:
- Repeating the exact same command on the same target returns “Already processed”.
- Use **`@numrh-saas /rerun`** to re-run the most recent command, or add the keyword **`force`** to create a new run.

### Setup / الإعداد

```bash
# Install dependencies
npm install

# Setup Temporal
npm run temporal:setup

# Initialize project
npm run init
```

### Daily Operations / العمليات اليومية

```bash
# Start worker (required for workflows)
npm run worker

# Sync from GitHub
npm run cli sync now --workspace ./workspaces/my-project

# List tasks
npm run cli task list --workspace ./workspaces/my-project
npm run cli task list --workspace ./workspaces/my-project --state in_progress

# Start a task
npm run cli task start <task-id> --workspace ./workspaces/my-project

# Assign task to agent
npm run cli task assign <task-id> <agent-id> --workspace ./workspaces/my-project

# Move task to new state
npm run cli task move <task-id> ready --workspace ./workspaces/my-project
npm run cli task move <task-id> done --workspace ./workspaces/my-project

# View task details
npm run cli task show <task-id> --workspace ./workspaces/my-project
```

### Project Management / إدارة المشاريع

```bash
# List projects
npm run cli project list

# Show project details
npm run cli project show <name> --workspace ./workspaces/my-project

# Add new project
npm run cli project add <name> <owner/repo> <workspace-path>
```

### Agent Management / إدارة الوكلاء

```bash
# List agents
npm run cli agent list --workspace ./workspaces/my-project
npm run cli agent list --workspace ./workspaces/my-project --all

# Show agent details
npm run cli agent show <agent-id> --workspace ./workspaces/my-project

# Enable/disable agents
npm run cli agent enable <agent-id> --workspace ./workspaces/my-project
npm run cli agent disable <agent-id> --workspace ./workspaces/my-project
```

### Skills / المهارات

```bash
# List skills
npm run cli skill list --workspace ./workspaces/my-project

# Show skill details
npm run cli skill show <skill-name> --workspace ./workspaces/my-project
```

### Metrics / المقاييس

```bash
# List metrics
npm run cli metrics list --workspace ./workspaces/my-project
npm run cli metrics list --workspace ./workspaces/my-project --agent backend
```

### Knowledge Base / قاعدة المعرفة

```bash
# List knowledge entries
npm run cli kb list --workspace ./workspaces/my-project
npm run cli kb list --workspace ./workspaces/my-project --type api

# Search knowledge
npm run cli kb search "query" --workspace ./workspaces/my-project
```

### Monitoring / المراقبة

```bash
# System status
npm run cli system status

# Project status
npm run cli project status <name> --workspace ./workspaces/my-project

# Sync status
npm run cli sync status --workspace ./workspaces/my-project

# Workflow status
npm run cli workflow list
npm run cli workflow status <workflow-id>

# Temporal UI
open http://localhost:8080
```

---

## File Locations / مواقع الملفات

### Project Files

- Database: `./workspaces/<project>/.opencode/database.db`
- Config: `./workspaces/<project>/.opencode/config.json`
- Snapshots: `./workspaces/<project>/.opencode/snapshots/`

### Configuration Files

- Temporal: `.env.temporal`
- Package: `package.json`
- TypeScript: `tsconfig.json`

---

## Environment Variables / متغيرات البيئة

```bash
# Server
PORT=8081
OPENCODE_SERVER_URL=http://localhost:8080

# GitHub
GITHUB_TOKEN=your_github_token
GITHUB_WEBHOOK_SECRET=your_webhook_secret

# Model
MODEL=anthropic/claude-3-5-sonnet-20241022

# Temporal
TEMPORAL_AGENT_ACTIVITY_TIMEOUT_MS=600000
TEMPORAL_AGENT_PROCESS_TIMEOUT_MS=600000

# Features
ENABLE_SUBAGENTS=true
SUBAGENT_COMPLEXITY_THRESHOLD=5
METRICS_ENABLED=true

# Agent
AGENT_CMD=/home/github/.local/bin/agent
```

---

## Task States / حالات المهام

- `backlog` → `ready` → `in_progress` → `testing` → `done`
- Can also be: `blocked`, `review`

---

## Agent Types / أنواع الوكلاء

- `orchestrator` - Coordination
- `backend` - Backend development
- `frontend` - Frontend development
- `qa` - Testing
- `devops` - Infrastructure
- `generic` - General tasks

---

## Knowledge Base Types / أنواع قاعدة المعرفة

- `api` - API contracts
- `component` - UI components
- `test` - Test cases
- `decision` - Design decisions
- `documentation` - Docs

---

## Troubleshooting / حل المشاكل

### Temporal Not Running
```bash
docker-compose restart
docker-compose logs temporal
```

### GitHub CLI Issues
```bash
gh auth login
gh auth status
```

### Agent Not Found
```bash
export AGENT_CMD=/path/to/agent
```

### Rollback worker/workflow changes
See [WORKER_WORKFLOW_ROLLBACK.md](WORKER_WORKFLOW_ROLLBACK.md). Quick steps: revert code (`git revert HEAD` or checkout previous tag), rebuild, then restart workers (`./scripts/scale-workers.sh restart` or `docker compose up -d --build temporal-worker`).

---

## Common Workflows / سير العمل الشائعة

### Initial Setup
```bash
npm install
npm run temporal:setup
cp .env.example .env  # Edit with your tokens
npm run init
npm run worker  # In separate terminal
```

### Daily Workflow
```bash
# Sync latest tasks
npm run cli sync now --workspace ./workspaces/my-project

# View ready tasks
npm run cli task list --workspace ./workspaces/my-project --state ready

# Start a task
npm run cli task start <task-id> --workspace ./workspaces/my-project

# Monitor in Temporal UI
# http://localhost:8080
```

---

*For detailed documentation, see [USER_GUIDE.md](USER_GUIDE.md)*
