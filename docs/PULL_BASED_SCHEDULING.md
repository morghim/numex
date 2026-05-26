# Pull-Based Workspace Scheduling with Temporal
# جدولة مساحة العمل القائمة على السحب باستخدام Temporal

**Date:** 2026-01-15  
**Feature:** Automatic task scheduling using Temporal workflows

---

## Overview / نظرة عامة

### English
**Pull-based scheduling** automatically polls for READY tasks and starts agent coordination workflows. This eliminates the need to manually start workflows for each task.

### Arabic
**الجدولة القائمة على السحب** تبحث تلقائياً عن المهام الجاهزة وتبدأ سير عمل تنسيق الوكيل. هذا يلغي الحاجة لبدء سير العمل يدوياً لكل مهمة.

---

## How It Works / كيف يعمل

### Architecture / البنية

```
┌─────────────────────────────────────────────────────────┐
│  Task Scheduler Workflow (Continuous Loop)              │
│  ┌───────────────────────────────────────────────────┐  │
│  │  1. Poll for READY tasks (every 30s)              │  │
│  │  2. Check running workflows                      │  │
│  │  3. Start agent coordination for ready tasks     │  │
│  │  4. Track concurrent tasks (max 5)               │  │
│  │  5. Wait and repeat                              │  │
│  └───────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘
                        │
                        ▼
        ┌───────────────────────────────┐
        │  Agent Coordination Workflow  │
        │  (One per task)               │
        └───────────────────────────────┘
```

---

## Usage / الاستخدام

### 1. Start Task Scheduler / بدء جدولة المهام

**Basic usage:**
```bash
npm run cli workflow scheduler:start -- --workspace /path/to/workspace
```

**With custom options:**
```bash
npm run cli workflow scheduler:start \
  --workspace /path/to/workspace \
  --poll-interval 60 \
  --max-concurrent 10
```

**Run scheduling for all workspaces:**
```bash
npm run cli workflow scheduler:start -- --all
```

**Docker (dev/prod):** The `scheduler` service in `docker-compose.yml` and `docker-compose.prod.yml` runs `workflow scheduler:start --all` once at startup (then exits). To run it again: `docker compose run --rm scheduler` (or `docker compose -f docker-compose.prod.yml run --rm scheduler`).

**Options:**
- `--workspace <path>` - Workspace path (required unless `--all` is set)
- `--all` - Start a scheduler for every discovered workspace (under `WORKSPACES_DIR` / `workspaces/`)
- `--poll-interval <seconds>` - How often to check for ready tasks (default: 30s)
- `--max-concurrent <number>` - Maximum concurrent tasks (default: 5)

### 2. Stop Task Scheduler / إيقاف جدولة المهام

```bash
npm run cli workflow scheduler:stop <workflow-id>
```

Or find and cancel via Temporal UI: http://localhost:8080

---

## Workflow Types / أنواع سير العمل

### 1. Continuous Scheduler (`taskSchedulerWorkflow`)
**Runs continuously**, polling for tasks in a loop.

**Use when:**
- You want continuous automatic scheduling
- Tasks are created frequently
- You need real-time task processing

**Example:**
```typescript
const handle = await client.workflow.start(taskSchedulerWorkflow, {
  taskQueue: 'opencode-tasks',
  workflowId: 'task-scheduler-1',
  args: [{
    workspacePath: '/path/to/workspace',
    pollIntervalSeconds: 30,
    maxConcurrentTasks: 5,
    enabled: true,
  }],
});
```

### 2. Scheduled Scheduler (`scheduledTaskSchedulerWorkflow`)
**Runs on a schedule** (e.g., every minute) using Temporal's scheduling feature.

**Use when:**
- You want scheduled runs (e.g., every minute)
- You prefer event-driven over continuous polling
- You want to use Temporal's built-in scheduling

**Example (using Temporal Schedule):**
```typescript
// Create a schedule that runs every minute
const schedule = await client.schedule.create({
  scheduleId: 'task-scheduler-schedule',
  spec: {
    intervals: [{ every: '1m' }],
  },
  action: {
    type: 'startWorkflow',
    workflowType: scheduledTaskSchedulerWorkflow,
    arguments: [{
      workspacePath: '/path/to/workspace',
      maxConcurrentTasks: 5,
    }],
  },
});
```

---

## Configuration / التكوين

### Poll Interval / فاصل الاستطلاع

**Default:** 30 seconds

**Recommendations:**
- **High frequency tasks:** 10-15 seconds
- **Normal:** 30 seconds
- **Low frequency:** 60-120 seconds

### Max Concurrent Tasks / الحد الأقصى للمهام المتزامنة

**Default:** 5 tasks

**Considerations:**
- Agent capacity
- System resources
- Task complexity

**Recommendations:**
- **Small projects:** 3-5 tasks
- **Medium projects:** 5-10 tasks
- **Large projects:** 10-20 tasks

---

## How Tasks Are Selected / كيف يتم اختيار المهام

The scheduler selects tasks based on:

1. **State:** Must be `READY`
2. **Assignment:** Must not have an assigned agent
3. **Running workflows:** Must not already have a running workflow
4. **Concurrency limit:** Must be within max concurrent tasks

**Selection logic:**
```typescript
// 1. Get all READY tasks
const readyTasks = await getReadyTasksActivity(workspacePath);

// 2. Filter out tasks with running workflows
const tasksToProcess = readyTasks.filter(
  (task) => !runningWorkflows.has(`task-${task.id}`)
);

// 3. Limit by max concurrent
const tasksToStart = tasksToProcess.slice(0, maxConcurrent - runningCount);
```

---

## Monitoring / المراقبة

### Temporal UI
View scheduler workflow status:
```
http://localhost:8080
```

### CLI Commands
```bash
# Check scheduler status
npm run cli workflow status <scheduler-workflow-id>

# List all workflows
npm run cli workflow list
```

### Logs
The scheduler logs:
- ✅ Tasks found and started
- ⏸️ Max concurrent reached
- ❌ Errors starting workflows
- 🧹 Completed workflows removed from tracking

---

## Example Flow / مثال على التدفق

### Scenario: 3 READY tasks, max concurrent = 2

1. **Poll 1 (T=0s):**
   - Found: 3 READY tasks
   - Running: 0
   - Start: Task 1, Task 2
   - Status: 2 running, 1 waiting

2. **Poll 2 (T=30s):**
   - Found: 1 READY task (Task 3)
   - Running: 2 (Task 1, Task 2)
   - Start: None (max reached)
   - Status: 2 running, 1 waiting

3. **Poll 3 (T=60s):**
   - Found: 1 READY task (Task 3)
   - Running: 1 (Task 2, Task 1 completed)
   - Start: Task 3
   - Status: 2 running, 0 waiting

---

## Best Practices / أفضل الممارسات

### 1. **Poll Interval**
- Don't poll too frequently (< 10s) - wastes resources
- Don't poll too infrequently (> 120s) - delays task processing
- **Recommended:** 30-60 seconds

### 2. **Concurrency**
- Start with default (5) and adjust based on:
  - Agent performance
  - System resources
  - Task complexity

### 3. **Error Handling**
- Scheduler continues even if one task fails
- Failed tasks remain in READY state
- Check logs for errors

### 4. **Monitoring**
- Monitor scheduler workflow in Temporal UI
- Check task completion rates
- Adjust poll interval and concurrency as needed

---

## Troubleshooting / استكشاف الأخطاء

### Scheduler not starting tasks

**Check:**
1. Are there READY tasks?
   ```bash
   npm run cli task list -- --workspace <path> --state READY
   ```

2. Is scheduler workflow running?
   ```bash
   npm run cli workflow status <scheduler-workflow-id>
   ```

3. Check Temporal UI for errors

### Tasks stuck in READY

**Possible causes:**
- Max concurrent reached
- No available agents
- Workflow errors

**Solution:**
- Check scheduler logs
- Verify agents are enabled
- Check workflow status

### High resource usage

**Solution:**
- Increase poll interval
- Reduce max concurrent tasks
- Optimize agent workflows

---

## Advanced: Using Temporal Schedules / متقدم: استخدام جداول Temporal

For production, use Temporal's built-in scheduling:

```typescript
import { Client } from '@temporalio/client';

const client = await createTemporalClient();

// Create schedule
const schedule = await client.schedule.create({
  scheduleId: 'task-scheduler-production',
  spec: {
    intervals: [{ every: '30s' }], // Run every 30 seconds
  },
  action: {
    type: 'startWorkflow',
    workflowType: scheduledTaskSchedulerWorkflow,
    taskQueue: 'opencode-tasks',
    arguments: [{
      workspacePath: '/path/to/workspace',
      pollIntervalSeconds: 30,
      maxConcurrentTasks: 5,
    }],
  },
});

console.log('✅ Schedule created:', schedule.scheduleId);
```

**Benefits:**
- Built-in retry logic
- Better observability
- Easier management
- Production-ready

---

## Summary / الملخص

✅ **Pull-based scheduling** automatically processes READY tasks  
✅ **Configurable** poll interval and concurrency  
✅ **Reliable** using Temporal workflows  
✅ **Scalable** handles multiple tasks efficiently  

**Start scheduler:**
```bash
npm run cli workflow scheduler:start -- --workspace <path>
```

**Monitor:**
- Temporal UI: http://localhost:8080
- CLI: `npm run cli workflow status <id>`

---

**Created:** 2026-01-15  
**Feature:** Pull-based workspace scheduling with Temporal
