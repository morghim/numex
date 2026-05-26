# Using Numrh Workspace & Monitoring Logs / استخدام Workspace Numrh ومراقبة السجلات

## Quick Start / البدء السريع

### 1. Set Workspace Path / تحديد مسار Workspace

The numrh workspace is typically located at:
```bash
./workspaces/numrh-platform
# or
/home/github/numrh-platform
```

### 2. Start Tasks / بدء المهام

```bash
# Start a single task
npm run cli task start <task-id> --workspace ./workspaces/numrh-platform

# Or start multiple backlog tasks
npm run cli task start-backlog --workspace ./workspaces/numrh-platform --limit 5
```

### 3. View Temporal Worker Logs / عرض سجلات Temporal Worker

```bash
# View logs (follow mode)
docker-compose logs -f temporal-worker

# View last 100 lines
docker-compose logs --tail 100 temporal-worker

# View logs with timestamps
docker-compose logs -f --timestamps temporal-worker
```

---

## Complete Workflow / سير العمل الكامل

### Step 1: Check Docker Services / الخطوة 1: التحقق من خدمات Docker

```bash
# Check if services are running
docker-compose ps

# Start services if not running
docker-compose up -d

# Verify temporal-worker is running
docker ps | grep temporal-worker
```

### Step 2: List Tasks in Numrh Workspace / الخطوة 2: عرض المهام في Workspace Numrh

```bash
# List all tasks
npm run cli task list --workspace ./workspaces/numrh-platform

# List backlog tasks
npm run cli task list --workspace ./workspaces/numrh-platform --state BACKLOG

# List in-progress tasks
npm run cli task list --workspace ./workspace/numrh-platform --state IN_PROGRESS
```

### Step 3: Start Tasks / الخطوة 3: بدء المهام

```bash
# Start a specific task
npm run cli task start <task-id> --workspace ./workspaces/numrh-platform

# Start multiple backlog tasks (up to 5)
npm run cli task start-backlog --workspace ./workspaces/numrh-platform --limit 5

# Start all backlog tasks
npm run cli task start-backlog --workspace ./workspaces/numrh-platform --limit 100
```

**Example:**
```bash
# Get a task ID first
npm run cli task list --workspace ./workspaces/numrh-platform

# Then start it
npm run cli task start abc123def456 --workspace ./workspaces/numrh-platform
```

### Step 4: Monitor Logs / الخطوة 4: مراقبة السجلات

#### Option A: Follow Logs in Real-Time
```bash
# Follow temporal-worker logs (real-time)
docker-compose logs -f temporal-worker
```

#### Option B: View Recent Logs
```bash
# Last 50 lines
docker-compose logs --tail 50 temporal-worker

# Last 200 lines
docker-compose logs --tail 200 temporal-worker
```

#### Option C: View Logs with Timestamps
```bash
# Follow with timestamps
docker-compose logs -f --timestamps temporal-worker
```

#### Option D: View All Temporal Services
```bash
# All services
docker-compose logs -f

# Specific services
docker-compose logs -f temporal temporal-worker temporal-ui
```

---

## Understanding Logs / فهم السجلات

### What to Look For / ما الذي تبحث عنه

#### 1. Worker Startup / بدء Worker
```
🚀 Starting Temporal Worker
   Address: temporal:7233
   Namespace: default
   Task Queue: opencode-tasks
```

#### 2. Workflow Execution / تنفيذ Workflow
```
[Workflow] Starting agent coordination workflow
[Workflow] Task ID: abc123
[Workflow] Agent matched: cursor-agent
```

#### 3. Activity Execution / تنفيذ Activity
```
[Activity] matchAgentToTaskActivity started
[Activity] matchAgentToTaskActivity completed
[Activity] getAgentResponseActivity started
```

#### 4. Agent Execution / تنفيذ Agent
```
[Agent] Spawning agent process
[Agent] Agent session ID: sess_abc123
[Agent] Agent response received
```

#### 5. Errors / الأخطاء
```
[Error] Failed to match agent: No suitable agent found
[Error] Activity failed: getAgentResponseActivity
[Error] Workflow failed: Task not found
```

---

## Complete Example / مثال كامل

### Scenario: Start Task and Monitor / السيناريو: بدء مهمة ومراقبتها

```bash
# Terminal 1: Start monitoring logs
docker-compose logs -f temporal-worker

# Terminal 2: Start the task
npm run cli task start abc123 --workspace ./workspaces/numrh-platform

# You'll see in Terminal 1:
# - Worker receiving workflow
# - Activities executing
# - Agent spawning
# - Workflow completion
```

### Step-by-Step / خطوة بخطوة

```bash
# 1. Check workspace exists
ls -la ./workspaces/numrh-platform

# 2. List available tasks
npm run cli task list --workspace ./workspaces/numrh-platform

# 3. Start a task (note the workflow ID from output)
npm run cli task start <task-id> --workspace ./workspaces/numrh-platform

# 4. In another terminal, watch logs
docker-compose logs -f temporal-worker

# 5. Analyze task progress
npm run cli task analyze <task-id> --workspace ./workspaces/numrh-platform
```

---

## Docker Compose Logs Commands / أوامر Docker Compose للسجلات

### Basic Commands / الأوامر الأساسية

```bash
# Follow logs (real-time)
docker-compose logs -f temporal-worker

# View last N lines
docker-compose logs --tail 100 temporal-worker

# View with timestamps
docker-compose logs --timestamps temporal-worker

# View since specific time
docker-compose logs --since 10m temporal-worker

# View logs from specific time
docker-compose logs --since 2024-01-01T10:00:00 temporal-worker
```

### Advanced Filtering / التصفية المتقدمة

```bash
# Filter by keyword
docker-compose logs temporal-worker | grep "Workflow"

# Filter errors
docker-compose logs temporal-worker | grep -i error

# Filter specific task
docker-compose logs temporal-worker | grep "task-abc123"

# Multiple filters
docker-compose logs temporal-worker | grep -E "Workflow|Activity|Error"
```

### Save Logs to File / حفظ السجلات في ملف

```bash
# Save to file
docker-compose logs temporal-worker > temporal-worker.log

# Save with timestamps
docker-compose logs --timestamps temporal-worker > temporal-worker.log

# Append to file
docker-compose logs temporal-worker >> temporal-worker.log
```

---

## Troubleshooting / حل المشاكل

### Issue 1: Worker Not Running
```bash
# Check status
docker-compose ps temporal-worker

# Check logs for errors
docker-compose logs temporal-worker

# Restart worker
docker-compose restart temporal-worker

# View startup logs
docker-compose logs temporal-worker | head -50
```

### Issue 2: No Logs Appearing
```bash
# Check if worker is running
docker ps | grep temporal-worker

# Check if workflow is running
# In Temporal UI: http://localhost:8080

# Verify workspace path
docker-compose exec temporal-worker ls -la /workspace
```

### Issue 3: Workspace Not Found
```bash
# Check docker-compose.yml workspace mount
cat docker-compose.yml | grep WORKSPACE_PATH

# Verify workspace exists
ls -la ./workspaces/numrh-platform

# Check environment variable
docker-compose exec temporal-worker env | grep WORKSPACE
```

### Issue 4: Tasks Not Starting
```bash
# Check Temporal connection
docker-compose logs temporal-worker | grep "Starting Temporal Worker"

# Check task queue
docker-compose logs temporal-worker | grep "Task Queue"

# Verify workflow is registered
docker-compose logs temporal-worker | grep "agentCoordinationWorkflow"
```

---

## Environment Variables / متغيرات البيئة

### In docker-compose.yml
```yaml
environment:
  - WORKSPACE_PATH=/workspace  # Path inside container
  - TEMPORAL_ADDRESS=temporal:7233
  - TEMPORAL_NAMESPACE=default
  - TEMPORAL_TASK_QUEUE=opencode-tasks
```

### Override Workspace Path / تجاوز مسار Workspace
```bash
# Set environment variable
export WORKSPACE_PATH=/path/to/numrh-platform

# Or in docker-compose.yml, change:
# - ${WORKSPACE_PATH:-./workspaces/numrh-platform}:/workspace:rw
```

---

## Quick Reference / مرجع سريع

### Start Task
```bash
npm run cli task start <task-id> --workspace ./workspaces/numrh-platform
```

### View Logs
```bash
docker-compose logs -f temporal-worker
```

### Check Status
```bash
# Task status
npm run cli task analyze <task-id> --workspace ./workspaces/numrh-platform

# Docker status
docker-compose ps

# Temporal UI
http://localhost:8080
```

### Common Workflow
```bash
# 1. List tasks
npm run cli task list --workspace ./workspaces/numrh-platform

# 2. Start task (in one terminal)
npm run cli task start <task-id> --workspace ./workspaces/numrh-platform

# 3. Watch logs (in another terminal)
docker-compose logs -f temporal-worker

# 4. Monitor progress
npm run cli task analyze <task-id> --workspace ./workspaces/numrh-platform
```

---

## Tips / نصائح

1. **Use two terminals:**
   - Terminal 1: Run CLI commands
   - Terminal 2: Watch logs with `docker-compose logs -f temporal-worker`

2. **Filter logs:**
   ```bash
   docker-compose logs -f temporal-worker | grep "task-<task-id>"
   ```

3. **Check Temporal UI:**
   - Open http://localhost:8080
   - See workflow execution visually
   - View activity details

4. **Save important logs:**
   ```bash
   docker-compose logs temporal-worker > logs-$(date +%Y%m%d-%H%M%S).log
   ```

5. **Monitor multiple services:**
   ```bash
   docker-compose logs -f temporal temporal-worker
   ```

---

## Summary / الملخص

**To use numrh workspace and monitor logs:**

1. ✅ **Start task:**
   ```bash
   npm run cli task start <task-id> --workspace ./workspaces/numrh-platform
   ```

2. ✅ **Watch logs:**
   ```bash
   docker-compose logs -f temporal-worker
   ```

3. ✅ **Monitor progress:**
   ```bash
   npm run cli task analyze <task-id> --workspace ./workspaces/numrh-platform
   ```

This gives you complete visibility into task execution! 🚀
