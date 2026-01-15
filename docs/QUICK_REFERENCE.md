# Quick Reference / مرجع سريع
# OpenCode GitHub Bridge

## Common Commands / الأوامر الشائعة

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
# Start worker
npm run worker

# Sync from GitHub
npm run cli sync now --workspace ./workspaces/my-project

# List tasks
npm run cli task list --workspace ./workspaces/my-project

# Assign task
npm run cli task assign <task-id> <agent-id> --workspace ./workspaces/my-project

# Move task
npm run cli task move <task-id> ready --workspace ./workspaces/my-project
```

### Monitoring / المراقبة

```bash
# System status
npm run cli system status

# Project status
npm run cli project status --workspace ./workspaces/my-project

# Sync status
npm run cli sync status --workspace ./workspaces/my-project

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
# Temporal
TEMPORAL_ADDRESS=localhost:7233
TEMPORAL_NAMESPACE=default
TEMPORAL_TASK_QUEUE=opencode-tasks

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

---

*For detailed documentation, see other docs in this directory*
