# Analyzing Running Workflow Execution / تحليل تنفيذ Workflow أثناء التشغيل

## Overview / نظرة عامة

When a task workflow is running, you can analyze its current execution status, see which steps have completed, and monitor progress in real-time.

## Quick Command / الأمر السريع

```bash
npm run cli task analyze <task-id>
```

This command now shows:
- ✅ **Workflow Status** - Running, Completed, or Failed
- ✅ **Current Execution Step** - What's happening right now
- ✅ **Step-by-Step Progress** - Which activities have completed
- ✅ **Workflow Output** - Results when completed
- ✅ **Real-time Status** - Duration, progress estimation

---

## What You'll See / ما ستراه

### 1. Workflow Execution Status / حالة تنفيذ Workflow

```
🔄 Workflow Execution Status:
   ✅ Workflow Found:
      ID: task-abc123-1704067200000
      Status: RUNNING
      Type: agentCoordinationWorkflow
      Start Time: 2024-01-01T10:00:00Z
      Running for: 125s

   ⏳ Workflow is currently running...
      Current Step: Based on task state "IN_PROGRESS"
      Estimated Progress: 2-7. Agent matching, assignment, workspace creation, or execution

   💡 To see real-time execution:
      Temporal UI: http://localhost:8080
      Search for workflow ID: task-abc123-1704067200000
```

### 2. Detailed Execution Steps / خطوات التنفيذ التفصيلية

```
📊 Execution Steps & Current Status:
   ✅ 1. Task Created (2024-01-01T10:00:00Z) - Task initialized in database
   ✅ 2. Workflow Started (Started) - Workflow ID: task-abc123-1704067200000
   ✅ 3. Agent Matched - Agent: Cursor Agent (cursor)
      ↳ Activity: matchAgentToTaskActivity (in progress)
   ✅ 4. Task Assigned - Agent assigned
   ✅ 5. State → IN_PROGRESS (2024-01-01T10:01:00Z) - Current state: IN_PROGRESS
   ⏳ 6. Workspace Created - Workspace creation pending
      ↳ Activity: createAgentWorkspaceActivity (in progress)
   ⏳ 7. Context Loaded - Knowledge base context loaded
   ⏳ 8. Agent Executing - Agent is processing...
      ↳ Activity: getAgentResponseActivity (in progress)
   ⏸️ 9. State → TESTING - Waiting for completion
   ⏸️ 10. PR Created (if needed) - Draft PR created for long tasks
```

### 3. Status Indicators / مؤشرات الحالة

- ✅ **Completed** - Step finished successfully
- ⏳ **In Progress** - Currently executing
- ⏸️ **Pending** - Waiting to start
- ❌ **Failed** - Step failed
- ❓ **Unknown** - Status unclear

---

## Workflow States / حالات Workflow

### RUNNING / قيد التشغيل
- Workflow is actively executing
- Shows current step and estimated progress
- Displays running duration
- Lists activities currently in progress

### COMPLETED / مكتمل
- Shows workflow result
- Displays success status
- Shows PR information (if created)
- Shows agent response preview
- Displays total duration

### FAILED / فشل
- Indicates failure reason
- Points to Temporal UI for error details
- Shows which step failed

### TIMED_OUT / انتهت المهلة
- Workflow exceeded timeout
- Check Temporal UI for details

---

## Real-Time Monitoring / المراقبة في الوقت الفعلي

### Method 1: CLI Command (Refresh)
```bash
# Run multiple times to see progress
npm run cli task analyze <task-id>
# Wait a few seconds
npm run cli task analyze <task-id>  # See updated status
```

### Method 2: Temporal UI (Best for Real-Time)
```
1. Open: http://localhost:8080
2. Search for workflow ID or task ID
3. Click on workflow
4. View "History" tab for step-by-step execution
5. Watch activities execute in real-time
```

### Method 3: Workflow Status Command
```bash
# If you have workflow ID
npm run cli workflow status <workflow-id>
```

---

## Understanding Execution Steps / فهم خطوات التنفيذ

### Step 1: Task Created ✅
- Task initialized in database
- Always completed if task exists

### Step 2: Workflow Started ✅
- Temporal workflow instance created
- Workflow ID generated

### Step 3: Agent Matched ✅
- System finds suitable agent for task
- Activity: `matchAgentToTaskActivity`
- Shows matched agent name and type

### Step 4: Task Assigned ✅
- Agent assigned to task
- Activity: `assignTaskActivity`
- Task linked to agent

### Step 5: State → IN_PROGRESS ✅
- Task state updated
- Activity: `updateTaskStateActivity`
- Indicates agent work has started

### Step 6: Workspace Created ✅
- Agent-specific workspace created
- Activity: `createAgentWorkspaceActivity`
- Shows workspace path

### Step 7: Context Loaded ✅
- Knowledge base context retrieved
- Activity: `getTaskContextActivity`
- Context added to agent prompt

### Step 8: Agent Executing ⏳
- Agent processes the task
- Activity: `getAgentResponseActivity`
- Longest step (up to 10 minutes)
- Shows session ID when completed

### Step 9: State → TESTING ✅
- Agent work completed
- Activity: `updateTaskStateActivity`
- Task ready for testing

### Step 10: PR Created (if needed) ✅
- Draft PR created for complex tasks
- Activity: `createDraftPullRequestActivity`
- Only for long tasks (not short tasks)

---

## Example Outputs / أمثلة على المخرجات

### Example 1: Workflow Just Started
```
Status: RUNNING
Running for: 15s
Current Step: 2-7. Agent matching, assignment, workspace creation, or execution
Step 3: ⏳ Agent Matched - Waiting for agent matching
```

### Example 2: Agent Executing
```
Status: RUNNING
Running for: 245s
Current Step: 2-7. Agent matching, assignment, workspace creation, or execution
Step 8: ⏳ Agent Executing - Agent is processing...
   ↳ Activity: getAgentResponseActivity (in progress)
```

### Example 3: Workflow Completed
```
Status: COMPLETED
Duration: 420s

📊 Workflow Result:
   Success: ✅
   Session ID: sess_abc123
   PR Created: #42 - [Draft] cursor - Fix login bug
   PR URL: https://github.com/user/repo/pull/42
   Agent Response Preview: I've successfully fixed the login bug by...
```

---

## Troubleshooting / حل المشاكل

### Workflow Not Found
```
⚠️ Workflow not found with exact ID pattern
Expected pattern: task-<task-id>-*

💡 To find workflow:
   1. Check Temporal UI: http://localhost:8080
   2. Search for workflows containing: "<task-id>"
   3. Or check workflow list in Temporal UI
```

**Solution:**
- Check Temporal UI for all workflows
- Workflow ID might use different pattern
- Task might not have workflow started yet

### Task IN_PROGRESS but No Workflow
```
⚠️ Note: Task is IN_PROGRESS but workflow not found.
   This might indicate:
   - Workflow ID uses different pattern
   - Workflow was started manually
   - Check Temporal UI for all running workflows
```

**Solution:**
- Check Temporal UI for running workflows
- Verify workflow was actually started
- Check if workflow failed silently

### Workflow Stuck
If workflow is RUNNING for too long:
1. Check Temporal UI for errors
2. Check worker logs: `docker-compose logs -f temporal-worker`
3. Verify agent is responding
4. Consider cancelling and restarting

---

## Best Practices / أفضل الممارسات

1. **Note Workflow ID** when starting task
   ```bash
   npm run cli task start <task-id>
   # Copy the Workflow ID from output
   ```

2. **Use Temporal UI** for detailed real-time monitoring
   - Best visual representation
   - See activity inputs/outputs
   - View error details

3. **Run analyze command** periodically
   ```bash
   # Every 30 seconds while workflow runs
   watch -n 30 "npm run cli task analyze <task-id>"
   ```

4. **Check GitHub comments** for agent progress
   - Agent posts start/completion comments
   - Shows PR information
   - Displays agent notes

5. **Monitor worker logs** for errors
   ```bash
   docker-compose logs -f temporal-worker
   ```

---

## Related Commands / الأوامر ذات الصلة

```bash
# Analyze task (shows workflow execution)
npm run cli task analyze <task-id>

# Show task details
npm run cli task show <task-id>

# Workflow status (if you have workflow ID)
npm run cli workflow status <workflow-id>

# List all tasks
npm run cli status tasks

# Check running tasks
npm run cli status tasks --state IN_PROGRESS
```

---

## Summary / الملخص

The `task analyze` command now provides comprehensive workflow execution analysis:

✅ **Real-time status** of running workflows
✅ **Step-by-step progress** with activity details
✅ **Workflow results** when completed
✅ **Error information** when failed
✅ **Guidance** on viewing detailed execution

Use it to monitor task execution and understand what's happening at each step!
