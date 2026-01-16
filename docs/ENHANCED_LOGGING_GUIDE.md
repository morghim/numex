# Enhanced Temporal Logging Guide / دليل السجلات المحسنة في Temporal

## ✅ What Was Added / ما تم إضافته

Enhanced logging has been added throughout the workflow and activities to provide detailed visibility into agent execution status.

---

## 📊 Log Categories / فئات السجلات

### 1. Workflow-Level Logs / سجلات مستوى Workflow

**Location:** `agent-coordination.workflow.ts`

**Logs Added:**
- ✅ Step-by-step execution progress
- ✅ Task classification (SHORT vs LONG)
- ✅ Agent matching results
- ✅ Task state transitions
- ✅ Workspace creation status
- ✅ Agent execution start/completion
- ✅ PR creation attempts and results
- ✅ Workflow completion status
- ✅ Error details with context

**Example Logs:**
```
📋 Step 1: Getting task details
✅ Task loaded
📊 Step 2: Analyzing task type
✅ Task classified: LONG (will create PR)
🤖 Step 3: Matching agent to task
✅ Agent matched successfully
🚀 Step 8: Starting agent execution
⏳ Agent is now running...
✅ Agent execution completed
🔀 Step 10: Checking PR creation requirements
⏭️ Skipping PR creation: no_github_issue_number
🎉 Workflow completed successfully
```

---

### 2. Activity-Level Logs / سجلات مستوى Activity

#### Agent Activities / أنشطة الوكيل

**`matchAgentToTaskActivity`:**
```
🔍 [Activity] Matching agent to task
   Task ID: ...
   Status: MATCHING_AGENT
✅ [Activity] Agent matched successfully
   Agent ID: ...
   Match score: ...
   Status: AGENT_MATCHED
```

**`getAgentResponseActivity`:**
```
🚀 [Activity] Starting agent execution...
   Status: AGENT_STARTING
⏳ [Activity] Agent is now running and processing the task...
   Status: AGENT_RUNNING
✅ [Activity] Agent execution completed successfully
   Status: AGENT_COMPLETED
   Duration: ...s
```

#### Task Activities / أنشطة المهام

**`updateTaskStateActivity`:**
```
🔄 [Activity] Updating task state
   New state: IN_PROGRESS
   Status: UPDATING_STATE
✅ [Activity] Task state updated successfully
   Status: STATE_UPDATED
```

**`assignTaskActivity`:**
```
📌 [Activity] Assigning task to agent
   Status: ASSIGNING_TASK
✅ [Activity] Task assigned successfully
   Status: TASK_ASSIGNED
```

#### Workspace Activities / أنشطة Workspace

**`createAgentWorkspaceActivity`:**
```
📦 [Activity] Creating agent workspace
   Status: CREATING_WORKSPACE
✅ [Activity] Agent workspace created successfully
   Status: WORKSPACE_CREATED
```

**`getAgentWorkspaceActivity`:**
```
🔍 [Activity] Getting agent workspace
   Status: CHECKING_WORKSPACE
✅ [Activity] Existing workspace found
   Status: WORKSPACE_FOUND
```

#### Knowledge Base Activities / أنشطة قاعدة المعرفة

**`getTaskContextActivity`:**
```
📚 [Activity] Loading knowledge base context
   Status: LOADING_CONTEXT
✅ [Activity] Context loaded
   Context entries: ...
   Status: CONTEXT_LOADED
```

#### GitHub Activities / أنشطة GitHub

**`createDraftPullRequestActivity`:**
```
🔨 [Activity] Creating draft pull request
   Status: CREATING_PR
✅ [Activity] Draft pull request created successfully
   PR #: ...
   Status: PR_CREATED
```

---

## 🔍 How to Monitor / كيفية المراقبة

### Real-Time Monitoring / المراقبة في الوقت الفعلي

```bash
# Follow all logs
docker compose logs -f temporal-worker

# Filter by task ID
docker compose logs -f temporal-worker | grep "task-1768579914826-5ncdpjhmk"

# Filter by status
docker compose logs -f temporal-worker | grep -E "(AGENT_RUNNING|AGENT_COMPLETED|AGENT_FAILED)"

# Filter by step
docker compose logs -f temporal-worker | grep -E "(Step [0-9]|✅|❌|⏳)"
```

### View Recent Logs / عرض السجلات الأخيرة

```bash
# Last 100 lines
docker compose logs --tail 100 temporal-worker

# Last 200 lines with timestamps
docker compose logs --tail 200 --timestamps temporal-worker

# Since specific time
docker compose logs --since 10m temporal-worker
```

---

## 📋 Status Indicators / مؤشرات الحالة

### Agent Status / حالة الوكيل

- `AGENT_STARTING` - Agent execution starting
- `AGENT_RUNNING` - Agent is actively processing
- `AGENT_COMPLETED` - Agent finished successfully
- `AGENT_FAILED` - Agent execution failed
- `AGENT_MATCHED` - Agent found and matched
- `NO_AGENT_FOUND` - No suitable agent available

### Workflow Status / حالة Workflow

- `Step 1-10` - Current execution step
- `✅` - Step completed successfully
- `⏳` - Step in progress
- `❌` - Step failed
- `⚠️` - Warning

### Activity Status / حالة Activity

- `MATCHING_AGENT` - Finding agent
- `ASSIGNING_TASK` - Assigning task
- `UPDATING_STATE` - Changing task state
- `CREATING_WORKSPACE` - Creating workspace
- `LOADING_CONTEXT` - Loading knowledge base
- `CREATING_PR` - Creating pull request

---

## 🎯 Example Log Output / مثال على مخرجات السجلات

### Complete Workflow Execution / تنفيذ Workflow كامل

```
[Workflow] Starting agent coordination workflow { taskId: 'task-123' }
📋 Step 1: Getting task details
✅ Task loaded { title: 'Test Task', state: 'BACKLOG' }
📊 Step 2: Analyzing task type
✅ Task classified: LONG (will create PR)
🤖 Step 3: Matching agent to task
🔍 [Activity] Matching agent to task
   Status: MATCHING_AGENT
✅ [Activity] Agent matched successfully
   Agent ID: agent-123
   Status: AGENT_MATCHED
✅ Agent matched successfully { agentId: 'agent-123', score: 0.95 }
📌 Step 4: Assigning task to agent
📌 [Activity] Assigning task to agent
   Status: ASSIGNING_TASK
✅ [Activity] Task assigned successfully
   Status: TASK_ASSIGNED
🔄 Step 5: Updating task state to IN_PROGRESS
🔄 [Activity] Updating task state
   Status: UPDATING_STATE
✅ [Activity] Task state updated successfully
   Status: STATE_UPDATED
📚 Step 6: Loading knowledge base context
📚 [Activity] Loading knowledge base context
   Status: LOADING_CONTEXT
✅ [Activity] Context loaded { contextEntries: 3 }
📁 Step 7: Getting or creating agent workspace
📦 [Activity] Creating agent workspace
   Status: CREATING_WORKSPACE
✅ [Activity] Agent workspace created successfully
   Status: WORKSPACE_CREATED
🚀 Step 8: Starting agent execution
🚀 [Activity] Starting agent execution...
   Status: AGENT_STARTING
⏳ [Activity] Agent is now running and processing the task...
   Status: AGENT_RUNNING
   Start time: 2026-01-16T16:12:00.000Z
... (agent processing) ...
✅ [Activity] Agent execution completed successfully
   Status: AGENT_COMPLETED
   Duration: 245s
✅ Agent execution completed { responseLength: 1234 }
🔄 Step 9: Updating task state to TESTING
✅ Task state updated to TESTING
🔀 Step 10: Checking PR creation requirements
⏭️ Skipping PR creation: no_github_issue_number
🎉 Workflow completed successfully { prCreated: false }
```

---

## 🔍 Filtering Logs / تصفية السجلات

### By Status / حسب الحالة

```bash
# Agent running
docker compose logs temporal-worker | grep "AGENT_RUNNING"

# Agent completed
docker compose logs temporal-worker | grep "AGENT_COMPLETED"

# Agent failed
docker compose logs temporal-worker | grep "AGENT_FAILED"

# PR creation
docker compose logs temporal-worker | grep -E "(CREATING_PR|PR_CREATED|Skipping PR)"
```

### By Step / حسب الخطوة

```bash
# All steps
docker compose logs temporal-worker | grep "Step [0-9]"

# Specific step
docker compose logs temporal-worker | grep "Step 8"

# Agent execution step
docker compose logs temporal-worker | grep "Step 8.*agent execution"
```

### By Task / حسب المهمة

```bash
# Specific task
docker compose logs temporal-worker | grep "task-1768579914826-5ncdpjhmk"

# All tasks
docker compose logs temporal-worker | grep "taskId:"
```

---

## 📊 Status Summary / ملخص الحالة

### Quick Status Check / فحص سريع للحالة

```bash
# Check if agent is running
docker compose logs temporal-worker | grep "AGENT_RUNNING" | tail -1

# Check if agent completed
docker compose logs temporal-worker | grep "AGENT_COMPLETED" | tail -1

# Check workflow completion
docker compose logs temporal-worker | grep "Workflow completed" | tail -1

# Check for errors
docker compose logs temporal-worker | grep -E "(❌|ERROR|FAILED)" | tail -10
```

---

## 🎯 What You'll See / ما ستراه

### When Agent Starts / عند بدء الوكيل
```
🚀 Step 8: Starting agent execution
🚀 [Activity] Starting agent execution...
⏳ [Activity] Agent is now running and processing the task...
   Status: AGENT_RUNNING
```

### When Agent is Running / عندما يكون الوكيل قيد التشغيل
```
⏳ Agent is now running...
   Status: AGENT_RUNNING
   Start time: 2026-01-16T16:12:00.000Z
```

### When Agent Completes / عند اكتمال الوكيل
```
✅ [Activity] Agent execution completed successfully
   Status: AGENT_COMPLETED
   Duration: 245s
✅ Agent execution completed
```

### When PR Creation is Attempted / عند محاولة إنشاء PR
```
🔀 Step 10: Checking PR creation requirements
🔨 [Activity] Creating draft pull request
   Status: CREATING_PR
✅ [Activity] Draft pull request created successfully
   PR #: 42
   Status: PR_CREATED
```

### When PR is Skipped / عند تخطي PR
```
⏭️ Skipping PR creation
   Reason: no_github_issue_number
   Explanation: Task has no GitHub issue number
```

---

## ✅ Benefits / الفوائد

1. **Clear Status Visibility** - Know exactly what's happening
2. **Step-by-Step Progress** - See each workflow step
3. **Agent Execution Tracking** - Know when agent starts/runs/completes
4. **Error Context** - Detailed error information
5. **PR Creation Status** - See why PR was/wasn't created
6. **Performance Metrics** - Duration and timing information

---

## 📝 Quick Reference / مرجع سريع

### Monitor Agent Execution:
```bash
docker compose logs -f temporal-worker | grep -E "(AGENT_RUNNING|AGENT_COMPLETED|AGENT_FAILED)"
```

### Monitor Workflow Steps:
```bash
docker compose logs -f temporal-worker | grep "Step [0-9]"
```

### Monitor PR Creation:
```bash
docker compose logs -f temporal-worker | grep -E "(PR|Skipping PR|CREATING_PR)"
```

### Check for Errors:
```bash
docker compose logs temporal-worker | grep -E "(❌|ERROR|FAILED)" | tail -20
```

---

**All logs now include:**
- ✅ Step numbers and descriptions
- ✅ Status indicators (✅ ⏳ ❌ ⚠️)
- ✅ Activity status codes
- ✅ Timing information
- ✅ Detailed context
- ✅ Error details

**You can now easily track agent execution from start to finish!** 🚀
