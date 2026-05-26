# Starting Agent Work on Tasks via CLI / بدء عمل الـ Agent على المهام عبر CLI

## Quick Start / البدء السريع

### Method 1: Start Single Task / الطريقة 1: بدء مهمة واحدة

```bash
# List tasks first
npm run cli task list --workspace /home/github/numrh-platform

# Start agent workflow for a specific task
npm run cli task start <task-id> --workspace /home/github/numrh-platform

# With custom prompt
npm run cli task start <task-id> --workspace /home/github/numrh-platform --prompt "Implement this feature with tests"
```

### Method 2: Start Multiple Backlog Tasks / الطريقة 2: بدء عدة مهام من الـ backlog

```bash
# Start up to 5 backlog tasks automatically
npm run cli task start-backlog --workspace /home/github/numrh-platform

# Start specific number of tasks
npm run cli task start-backlog --workspace /home/github/numrh-platform --limit 10

# Start tasks in READY state
npm run cli task start-backlog --workspace /home/github/numrh-platform --state READY
```

---

## Complete Workflow / سير العمل الكامل

### Step 1: Sync from GitHub / الخطوة 1: المزامنة من GitHub

```bash
# Sync tasks from GitHub Projects
npm run cli sync now --workspace /home/github/numrh-platform
```

### Step 2: List Tasks / الخطوة 2: عرض المهام

```bash
# List all tasks
npm run cli task list --workspace /home/github/numrh-platform

# List backlog tasks only
npm run cli task list --workspace /home/github/numrh-platform --state BACKLOG

# List in progress tasks
npm run cli task list --workspace /home/github/numrh-platform --state IN_PROGRESS
```

### Step 3: Start Agent Work / الخطوة 3: بدء عمل الـ Agent

```bash
# Start single task
npm run cli task start <task-id> --workspace /home/github/numrh-platform

# Or start multiple backlog tasks
npm run cli task start-backlog --workspace /home/github/numrh-platform --limit 5
```

### Step 4: Monitor Workflows / الخطوة 4: مراقبة الـ Workflows

```bash
# Check workflow status
npm run cli workflow status <workflow-id>

# View in Temporal UI
# Open: http://localhost:8080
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

## Examples / أمثلة

### Example 1: Start First Backlog Task

```bash
# 1. List backlog tasks
npm run cli task list --workspace /home/github/numrh-platform --state BACKLOG

# 2. Get task ID from output, then start it
npm run cli task start task-1234567890-abc --workspace /home/github/numrh-platform
```

### Example 2: Start All Ready Tasks

```bash
npm run cli task start-backlog --workspace /home/github/numrh-platform --state READY --limit 10
```

### Example 3: Start with Custom Prompt

```bash
npm run cli task start task-1234567890-abc \
  --workspace /home/github/numrh-platform \
  --prompt "Implement this feature following the existing patterns. Add comprehensive tests."
```

---

## Troubleshooting / استكشاف الأخطاء

### No Tasks Found

```bash
# Sync from GitHub first
npm run cli sync now --workspace /home/github/numrh-platform
```

### Workflow Not Starting

1. **Check Temporal Worker is running:**
   ```bash
   docker compose ps temporal-worker
   ```

2. **Check Temporal Server is healthy:**
   ```bash
   docker compose ps temporal
   ```

3. **View worker logs:**
   ```bash
   docker compose logs temporal-worker --tail 50
   ```

### Task Not Assigned to Agent

```bash
# Manually assign task to agent
npm run cli task assign <task-id> [agent-id] --workspace /home/github/numrh-platform

# Or let workflow auto-assign (it will match agent automatically)
```

---

## Notes / ملاحظات

- **Temporal Worker must be running** for workflows to execute
- Tasks are automatically matched to agents based on file patterns and specializations
- Workflows create isolated agent workspaces (snapshots)
- Agent will create draft PRs when work is complete (for longer tasks)
- Monitor workflows in Temporal UI: http://localhost:8080
