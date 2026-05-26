# Task Execution Analysis Guide / دليل تحليل تنفيذ المهام

This guide explains how to analyze all steps and outputs for a task execution.

## Quick Analysis / التحليل السريع

### 1. Analyze Task Steps
```bash
# Analyze a specific task
npm run cli task analyze <task-id>

# With workspace
npm run cli task analyze <task-id> --workspace ./workspaces/my-project

# JSON output
npm run cli task analyze <task-id> --json
```

**Output includes:**
- ✅ Task information (ID, title, state, agent)
- ✅ Dependencies and blockers
- ✅ Files to modify/read
- ✅ Workflow status
- ✅ Agent workspace details
- ✅ GitHub integration info
- ✅ Execution steps summary

---

## Detailed Analysis Methods / طرق التحليل التفصيلي

### Method 1: Task Details / الطريقة 1: تفاصيل المهمة

```bash
# Show full task details
npm run cli task show <task-id>

# JSON format
npm run cli task show <task-id> --json
```

**Shows:**
- Task metadata
- Current state
- Assigned agent
- Session ID
- Dependencies/blockers
- Timestamps

---

### Method 2: Workflow Status / الطريقة 2: حالة Workflow

```bash
# Get workflow status (need workflow ID from task start output)
npm run cli workflow status <workflow-id>
```

**Workflow ID format:** `task-<task-id>-<timestamp>`

**Example:**
```bash
# When you start a task, you get:
# Workflow ID: task-abc123-1704067200000

# Then check status:
npm run cli workflow status task-abc123-1704067200000
```

---

### Method 3: Temporal UI / الطريقة 3: واجهة Temporal

**Access:** http://localhost:8080

**Features:**
1. **Workflow List** - See all running/completed workflows
2. **Workflow History** - View complete execution history
3. **Activity Logs** - See each activity execution
4. **Timeline** - Visual timeline of execution
5. **Input/Output** - View workflow inputs and results

**Steps:**
1. Open http://localhost:8080
2. Search for workflow by task ID
3. Click on workflow to see details
4. View "History" tab for step-by-step execution
5. Check "Activities" for individual activity results

---

### Method 4: Status Commands / الطريقة 4: أوامر الحالة

```bash
# List all tasks with their states
npm run cli status tasks

# Filter by state
npm run cli status tasks --state IN_PROGRESS
npm run cli status tasks --state TESTING
npm run cli status tasks --state DONE

# Combined status
npm run cli status all
```

---

### Method 5: Database Query / الطريقة 5: استعلام قاعدة البيانات

```bash
# Direct database access
sqlite3 ./workspaces/my-project/.opencode/database.db

# Query task
SELECT * FROM tasks WHERE id = '<task-id>';

# Query with agent info
SELECT 
  t.id,
  t.title,
  t.state,
  t.assigned_agent_id,
  a.name as agent_name,
  a.type as agent_type
FROM tasks t
LEFT JOIN agents a ON t.assigned_agent_id = a.id
WHERE t.id = '<task-id>';

# Query task history (if history table exists)
SELECT * FROM task_history WHERE task_id = '<task-id>' ORDER BY created_at;
```

---

## Execution Steps Breakdown / تفصيل خطوات التنفيذ

### Step 1: Task Creation ✅
- **When:** Task is created from backlog/GitHub
- **Check:** `task.createdAt`
- **Command:** `npm run cli task show <task-id>`

### Step 2: Agent Matching ✅
- **When:** Workflow starts, matches agent to task
- **Check:** `task.agent` field
- **Activity:** `matchAgentToTaskActivity`
- **View:** Temporal UI → Workflow History

### Step 3: Task Assignment ✅
- **When:** Agent is assigned to task
- **Check:** `task.assignedAgent` or `task.assigned_agent_id`
- **Activity:** `assignTaskActivity`
- **View:** `npm run cli task show <task-id>`

### Step 4: State Transition → IN_PROGRESS ✅
- **When:** Agent starts working
- **Check:** `task.state = 'IN_PROGRESS'`
- **Activity:** `updateTaskStateActivity`
- **View:** `npm run cli status tasks --state IN_PROGRESS`

### Step 5: Workspace Creation ✅
- **When:** Agent workspace is created
- **Check:** `task.workspacePath`
- **Activity:** `createAgentWorkspaceActivity`
- **View:** Check workspace directory exists

### Step 6: Context Loading ✅
- **When:** Knowledge base context is loaded
- **Activity:** `getTaskContextActivity`
- **View:** Temporal UI → Activity logs

### Step 7: Agent Execution ✅
- **When:** Agent processes the task
- **Check:** `task.sessionId` (if exists)
- **Activity:** `getAgentResponseActivity`
- **Duration:** Up to 10 minutes
- **View:** Temporal UI → Activity execution logs

### Step 8: State Transition → TESTING ✅
- **When:** Agent completes work
- **Check:** `task.state = 'TESTING'`
- **Activity:** `updateTaskStateActivity`
- **View:** `npm run cli status tasks --state TESTING`

### Step 9: PR Creation (if long task) ✅
- **When:** For complex tasks, draft PR is created
- **Activity:** `createDraftPullRequestActivity`
- **View:** GitHub repo or `npm run cli status pr`

### Step 10: GitHub Comment ✅
- **When:** Start/completion comments posted
- **Activity:** `createIssueCommentActivity`
- **View:** GitHub issue comments

---

## Monitoring Workflow Execution / مراقبة تنفيذ Workflow

### Real-time Monitoring

1. **Start task:**
   ```bash
   npm run cli task start <task-id>
   # Note the Workflow ID from output
   ```

2. **Monitor in Temporal UI:**
   - Open http://localhost:8080
   - Search for workflow ID
   - Watch real-time execution

3. **Check task status:**
   ```bash
   npm run cli task analyze <task-id>
   ```

4. **Check workflow status:**
   ```bash
   npm run cli workflow status <workflow-id>
   ```

### Logs / السجلات

**Temporal Worker Logs:**
```bash
# Docker logs
docker-compose logs -f temporal-worker

# Or if running directly
# Check console output where worker is running
```

**Agent Execution Logs:**
- Agent output is captured in workflow activities
- View in Temporal UI → Activity execution
- Or check agent workspace logs (if agent writes logs)

---

## Troubleshooting / حل المشاكل

### Task Stuck in IN_PROGRESS

1. **Check workflow status:**
   ```bash
   npm run cli workflow status <workflow-id>
   ```

2. **Check Temporal UI:**
   - See if workflow is running or failed
   - Check activity execution errors

3. **Check agent workspace:**
   ```bash
   ls -la <workspace-path>
   ```

4. **Restart if needed:**
   ```bash
   # Cancel workflow
   npm run cli workflow cancel <workflow-id>
   
   # Restart task
   npm run cli task start <task-id>
   ```

### No Workflow Found

1. **Check if workflow ID pattern matches:**
   ```bash
   # Workflow ID format: task-<sanitized-task-id>-<timestamp>
   npm run cli task analyze <task-id>
   ```

2. **Search in Temporal UI:**
   - Use task ID to search
   - Check all workflows

3. **Verify Temporal is running:**
   ```bash
   docker ps | grep temporal
   ```

### Missing Agent Assignment

1. **Check available agents:**
   ```bash
   npm run cli status agents
   ```

2. **Check agent matching:**
   - View workflow history in Temporal UI
   - Check `matchAgentToTaskActivity` result

3. **Manually assign:**
   ```bash
   npm run cli task assign <task-id> <agent-id>
   ```

---

## Example Analysis Flow / مثال على سير التحليل

```bash
# 1. Start a task
npm run cli task start abc123
# Output: Workflow ID: task-abc123-1704067200000

# 2. Analyze task immediately
npm run cli task analyze abc123

# 3. Monitor workflow
npm run cli workflow status task-abc123-1704067200000

# 4. Check all tasks status
npm run cli status tasks

# 5. View in Temporal UI
# Open http://localhost:8080
# Search: task-abc123-1704067200000

# 6. After completion, analyze again
npm run cli task analyze abc123

# 7. Check PR if created
npm run cli status pr
```

---

## Output Interpretation / تفسير المخرجات

### Task States / حالات المهمة

- **BACKLOG** - Task not started
- **IN_PROGRESS** - Agent is working
- **TESTING** - Work completed, in testing
- **DONE** - Task completed
- **BLOCKED** - Task blocked (error or dependency)

### Workflow Status / حالة Workflow

- **RUNNING** - Currently executing
- **COMPLETED** - Successfully finished
- **FAILED** - Execution failed
- **CANCELLED** - Manually cancelled
- **TIMED_OUT** - Execution timeout

### Activity Status / حالة Activity

- **COMPLETED** - Activity finished successfully
- **FAILED** - Activity failed (check error)
- **TIMED_OUT** - Activity exceeded timeout
- **CANCELLED** - Activity was cancelled

---

## Best Practices / أفضل الممارسات

1. **Always note Workflow ID** when starting tasks
2. **Use Temporal UI** for detailed step-by-step analysis
3. **Check task state** regularly during execution
4. **Monitor logs** for errors or warnings
5. **Use analyze command** for quick overview
6. **Check GitHub comments** for agent progress updates

---

## Related Commands / الأوامر ذات الصلة

```bash
# Task management
npm run cli task list
npm run cli task show <task-id>
npm run cli task analyze <task-id>
npm run cli task start <task-id>

# Status
npm run cli status tasks
npm run cli status agents
npm run cli status all

# Workflow
npm run cli workflow status <workflow-id>
npm run cli workflow list

# System
npm run cli system config
npm run cli system logs
```
