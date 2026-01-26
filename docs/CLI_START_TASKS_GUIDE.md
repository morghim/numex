# How to Start Project Tasks with Agent via CLI / كيفية بدء مهام المشروع باستخدام Agent عبر CLI

## Quick Start / البدء السريع

### Prerequisites / المتطلبات

1. **Temporal Worker must be running:**
   ```bash
   docker compose ps temporal-worker
   # Should show: Up (healthy)
   ```

2. **Database migrations must be run:**
   ```bash
   npx tsx scripts/run-migrations.ts /home/github/numrh-platform
   ```

3. **Tasks must be synced from GitHub:**
   ```bash
   npm run cli sync now --workspace /home/github/numrh-platform
   ```

---

## Method 1: Start Single Task / الطريقة 1: بدء مهمة واحدة

### Step 1: List Tasks / الخطوة 1: عرض المهام

```bash
# List all backlog tasks
npm run cli task list --workspace /home/github/numrh-platform --state BACKLOG

# Or get task ID in JSON format
npm run cli task list --workspace /home/github/numrh-platform --state BACKLOG --json
```

### Step 2: Start Workflow / الخطوة 2: بدء الـ Workflow

```bash
# Start agent workflow for a specific task
npm run cli task start <task-id> --workspace /home/github/numrh-platform

# Example:
npm run cli task start task-1768485286937-zdzjbli16 --workspace /home/github/numrh-platform

# With custom prompt
npm run cli task start <task-id> \
  --workspace /home/github/numrh-platform \
  --prompt "Implement this feature with comprehensive tests"
```

### Step 3: Monitor Workflow / الخطوة 3: مراقبة الـ Workflow

```bash
# Check workflow status
npm run cli workflow status <workflow-id>

# Or view in Temporal UI
# Open: http://localhost:8080
```

---

## Method 2: Start Multiple Backlog Tasks / الطريقة 2: بدء عدة مهام من الـ backlog

```bash
# Start up to 5 backlog tasks automatically
npm run cli task start-backlog --workspace /home/github/numrh-platform

# Start specific number of tasks
npm run cli task start-backlog --workspace /home/github/numrh-platform --limit 10

# Start tasks in READY state
npm run cli task start-backlog --workspace /home/github/numrh-platform --state READY
```

---

## Complete Example / مثال كامل

```bash
# 1. Sync from GitHub
npm run cli sync now --workspace /home/github/numrh-platform

# 2. List backlog tasks
npm run cli task list --workspace /home/github/numrh-platform --state BACKLOG

# 3. Get task ID (from JSON output)
TASK_ID=$(npm run cli task list --workspace /home/github/numrh-platform --state BACKLOG --json 2>&1 | grep -v "Database initialized" | jq -r '.[0].id')

# 4. Start workflow
npm run cli task start "$TASK_ID" --workspace /home/github/numrh-platform

# 5. Monitor in Temporal UI
# Open: http://localhost:8080
```

---

## What Happens When You Start a Task / ماذا يحدث عند بدء مهمة

1. **Workflow Started**: `agentCoordinationWorkflow` starts in Temporal
2. **Task Retrieved**: Workflow gets task details from database
3. **Agent Matched**: System automatically matches best agent for task
4. **Task Assigned**: Task is assigned to matched agent
5. **Workspace Created**: Isolated agent workspace (snapshot) is created
6. **Agent Executes**: Agent works on task in isolated workspace
7. **PR Created**: For longer tasks, draft PR is created automatically
8. **GitHub Updated**: Task state syncs back to GitHub Projects

---

## Troubleshooting / استكشاف الأخطاء

### Error: "no such table: tasks"

**Solution**: Run migrations:
```bash
npx tsx scripts/run-migrations.ts /home/github/numrh-platform
```

### Error: "Temporal connection failed"

**Solution**: Check Temporal is running:
```bash
docker compose ps temporal
docker compose ps temporal-worker
```

### Error: "No tasks found"

**Solution**: Sync from GitHub first:
```bash
npm run cli sync now --workspace /home/github/numrh-platform
```

### Workflow Not Executing

1. **Check worker is running:**
   ```bash
   docker compose logs temporal-worker --tail 50
   ```

2. **Check Temporal UI:**
   ```bash
   # Open: http://localhost:8080
   # Look for your workflow ID
   ```

---

## Command Reference / مرجع الأوامر

### Task Commands

```bash
# List tasks
npm run cli task list [--workspace <path>] [--state <state>]

# Show task details
npm run cli task show <task-id> [--workspace <path>]

# Start agent workflow for task
npm run cli task start <task-id> [--workspace <path>] [--prompt <prompt>]

# Start workflows for backlog tasks
npm run cli task start-backlog [--workspace <path>] [--limit <n>] [--state <state>]

# Assign task to agent
npm run cli task assign <task-id> [agent-id] [--workspace <path>]

# Move task to new state
npm run cli task move <task-id> [state] [--workspace <path>]
```

### Workflow Commands

```bash
# List workflows (view in UI)
npm run cli workflow list

# Show workflow status
npm run cli workflow status <workflow-id>

# Cancel workflow
npm run cli workflow cancel <workflow-id>
```

### Status Commands

```bash
# Show all status
npm run cli status all --workspace /home/github/numrh-platform

# Show tasks status
npm run cli status tasks --workspace /home/github/numrh-platform

# Show agents status
npm run cli status agents --workspace /home/github/numrh-platform
```

---

## Notes / ملاحظات

- **Temporal Worker must be running** in Docker for workflows to execute
- Tasks are **automatically matched** to agents based on file patterns
- Each agent gets an **isolated workspace** (snapshot) - original repo is protected
- **Draft PRs** are created automatically for longer tasks
- Monitor workflows in **Temporal UI**: http://localhost:8080

---

## Files Created / الملفات المُنشأة

- `src/cli/commands/task.commands.ts` - Updated with `start` and `start-backlog` commands
- `scripts/run-migrations.ts` - Script to run database migrations
- `docs/CLI_TASK_START.md` - Detailed documentation
- `docs/CLI_START_TASKS_GUIDE.md` - This guide
