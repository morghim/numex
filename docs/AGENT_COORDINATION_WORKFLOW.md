# Agent Coordination Workflow - Complete Guide / دليل شامل لـ Agent Coordination Workflow

## Overview / نظرة عامة

The `agentCoordinationWorkflow` is the main workflow that coordinates agent execution for tasks. It handles the complete lifecycle from task assignment to completion.

**Input:**
```typescript
{
  workspacePath: string;
  taskId: string;
  prompt: string;
}
```

**Output:**
```typescript
{
  success: boolean;
  sessionId: string | null;
  response?: string;
  error?: string;
  prInfo?: {
    number: number;
    url: string;
    title: string;
  };
}
```

---

## Complete Execution Flow / سير التنفيذ الكامل

### Phase 1: Initialization / المرحلة 1: التهيئة

#### Step 1.1: Get Task Details ✅
**Activity:** `getTaskActivity`
**Purpose:** Load task from database
**Timeout:** 1 minute

```typescript
const task = await getTaskActivity(input.workspacePath, input.taskId);
```

**What happens:**
- Retrieves task from database
- Validates task exists
- Returns task with all metadata

**If task not found:**
- Workflow returns error: `{ success: false, error: 'Task not found' }`
- Workflow stops

---

#### Step 1.2: Determine Task Type ✅
**Function:** `determineIsShortTask()`
**Purpose:** Classify task as short or long

**Criteria for Short Task:**
- ≤ 1 file to modify/read
- No dependencies or blockers
- Description < 500 characters

**Impact:**
- Short tasks: Commit directly, no PR
- Long tasks: Create draft PR after first commit

---

#### Step 1.3: Build Task Plan ✅
**Function:** `buildPlanLines()`
**Purpose:** Create execution plan for agent

**Plan includes:**
- Task context/description
- Files to modify
- Files to read
- Commit style guidance
- PR strategy (short vs long)
- GitHub issue reference (if exists)

---

#### Step 1.4: Load GitHub Repo Info ✅
**Activity:** `getProjectRepoActivity` (conditional)
**Purpose:** Get GitHub repository for task
**Timeout:** 5 minutes
**Retry:** 2 attempts

```typescript
if (githubIssueNumber) {
  githubRepo = await getProjectRepoActivity(input.workspacePath);
}
```

**What happens:**
- Retrieves GitHub repo from project config
- Used for posting comments and creating PRs
- If fails, workflow continues (non-critical)

---

### Phase 2: Agent Matching & Assignment / المرحلة 2: مطابقة وتعيين الوكيل

#### Step 2.1: Match Agent to Task ✅
**Activity:** `matchAgentToTaskActivity`
**Purpose:** Find best agent for the task
**Timeout:** 10 minutes
**Retry:** 2 attempts

```typescript
const matchResult = await matchAgentToTaskActivity(input.workspacePath, task);
```

**What happens:**
- Analyzes task requirements
- Matches against available agents
- Considers agent capabilities, labels, file patterns
- Returns agent ID, score, and reason

**Matching criteria:**
- Agent type compatibility
- File pattern matching
- Label matching
- Agent availability/enabled status

**If no agent found:**
- Workflow returns error: `{ success: false, error: 'No suitable agent found: <reason>' }`
- Workflow stops

---

#### Step 2.2: Assign Task to Agent ✅
**Activity:** `assignTaskActivity`
**Purpose:** Link task to selected agent
**Timeout:** 1 minute

```typescript
await assignTaskActivity(input.workspacePath, input.taskId, agentId);
```

**What happens:**
- Updates task in database
- Sets `assigned_agent_id` field
- Links task to agent

---

#### Step 2.3: Update Task State → IN_PROGRESS ✅
**Activity:** `updateTaskStateActivity`
**Purpose:** Mark task as in progress
**Timeout:** 1 minute

```typescript
await updateTaskStateActivity(input.workspacePath, input.taskId, 'in_progress');
```

**What happens:**
- Updates task state in database
- Triggers GitHub sync (if task linked to GitHub)
- Task now shows as "IN_PROGRESS"

---

### Phase 3: Context & Workspace Setup / المرحلة 3: إعداد السياق و Workspace

#### Step 3.1: Load Knowledge Base Context ✅
**Activity:** `getTaskContextActivity`
**Purpose:** Get relevant context for task
**Timeout:** 2 minutes

```typescript
const context = await getTaskContextActivity(input.workspacePath, input.taskId);
```

**What happens:**
- Queries knowledge base for task-related entries
- Retrieves API docs, components, tests, decisions
- Returns array of context entries

**Context types:**
- `api` - API contracts and endpoints
- `component` - UI component specs
- `test` - Test cases
- `decision` - Design decisions
- `documentation` - Documentation

---

#### Step 3.2: Build Enhanced Prompt ✅
**Function:** Builds prompt with context and workflow rules

**Prompt structure:**
1. Original prompt (from input)
2. Knowledge base context (if available)
3. Workflow rules:
   - Conventional commits
   - Short vs long task strategy
   - GitHub issue reference

**Example:**
```
Task: Fix login bug
Context: [API] {...}
[COMPONENT] {...}

=== WORKFLOW RULES ===
Use conventional commits with clear scope and small, reviewable changes.
This is a short task: implement the plan and commit directly without creating a PR.
Reference issue #42 in commits and PR title/body.
```

---

#### Step 3.3: Get Agent Details ✅
**Activity:** `getTaskActivity` (second call)
**Purpose:** Get agent info after assignment
**Timeout:** 1 minute

```typescript
const assignedTask = await getTaskActivity(input.workspacePath, input.taskId);
agentType = assignedTask.agent?.type || 'unknown';
agentName = assignedTask.agent?.name || 'Unknown Agent';
```

**What happens:**
- Retrieves task with agent relationship loaded
- Extracts agent name and type
- Used for workspace naming and comments

**If task not assigned:**
- Workflow returns error: `{ success: false, error: 'Task not assigned to agent' }`
- Workflow stops

---

#### Step 3.4: Get or Create Agent Workspace ✅
**Activities:** `getAgentWorkspaceActivity` → `createAgentWorkspaceActivity`
**Purpose:** Create isolated workspace for agent
**Timeout:** 5 minutes each

```typescript
// Try to get existing workspace
let agentWorkspacePath = await getAgentWorkspaceActivity(
  input.workspacePath,
  agentId,
  input.taskId
);

// Create if doesn't exist
if (!agentWorkspacePath) {
  agentWorkspacePath = await createAgentWorkspaceActivity(
    input.workspacePath,
    agentId,
    agentType,
    input.taskId,
    task.sessionId || undefined
  );
}
```

**What happens:**
- Checks for existing agent workspace
- Creates new workspace if needed
- Workspace is agent-specific and isolated
- Can resume from previous session if `sessionId` exists

**Workspace structure:**
- Each agent gets own workspace
- Isolated from other agents
- Can be reused across tasks

---

### Phase 4: GitHub Integration / المرحلة 4: تكامل GitHub

#### Step 4.1: Post Start Comment ✅
**Activity:** `createIssueCommentActivity` (conditional)
**Purpose:** Notify GitHub issue that agent started
**Timeout:** 5 minutes
**Retry:** 2 attempts

```typescript
if (githubRepo && githubIssueNumber) {
  const startComment = buildStartComment({...});
  await createIssueCommentActivity(githubRepo, githubIssueNumber, startComment);
}
```

**Comment includes:**
- Agent name and type
- Task title
- Mode (short vs long task)
- Workspace label
- Execution plan

**Example comment:**
```
🤖 **Agent Started**

- Agent: Cursor Agent (cursor)
- Task: Fix login bug
- Mode: Short task (commit only)
- Workspace: `agent-workspace-abc123`
- Plan:
  - Context: Fix authentication issue
  - Modify: src/auth/login.ts
  - Commit style: conventional commits, small and reviewable.
```

---

### Phase 5: Agent Execution / المرحلة 5: تنفيذ الوكيل

#### Step 5.1: Execute Agent ✅
**Activity:** `getAgentResponseActivity`
**Purpose:** Run agent to process task
**Timeout:** 10 minutes
**Retry:** 2 attempts

```typescript
const response = await getAgentResponseActivity(
  enhancedPrompt,
  agentWorkspacePath,
  {
    resumeSessionId: task.sessionId || undefined,
    timeout: 10 * 60 * 1000, // 10 minutes
  }
);
```

**What happens:**
- Spawns agent process in isolated workspace
- Sends enhanced prompt to agent
- Agent processes task (writes code, makes changes)
- Agent commits changes (conventional commits)
- Returns agent response/notes

**Agent behavior:**
- Short tasks: Commits directly to main branch
- Long tasks: Creates branch, commits, then PR created later
- Links commits to GitHub issue (if exists)
- Uses conventional commit format

**Response:**
- Agent's completion message
- Summary of work done
- Any notes or observations

**This is the longest step:**
- Can take up to 10 minutes
- Most of workflow time spent here
- Agent is actively working during this time

---

### Phase 6: Post-Execution / المرحلة 6: ما بعد التنفيذ

#### Step 6.1: Update Task State → TESTING ✅
**Activity:** `updateTaskStateActivity`
**Purpose:** Mark agent work as complete
**Timeout:** 1 minute

```typescript
await updateTaskStateActivity(input.workspacePath, input.taskId, 'testing');
```

**What happens:**
- Updates task state to "TESTING"
- Indicates agent work is done
- Task ready for review/testing

---

#### Step 6.2: Create Draft Pull Request ✅
**Activity:** `createDraftPullRequestActivity` (conditional)
**Purpose:** Create PR for long tasks
**Timeout:** 5 minutes
**Retry:** 2 attempts

```typescript
if (!isShortTask && task.githubIssueNumber) {
  prInfo = await createDraftPullRequestActivity(
    repo,
    task.githubIssueNumber,
    agentWorkspacePath,
    {
      title: `[Draft] ${agentType} - ${task.title}`,
      body: `This PR addresses issue #${task.githubIssueNumber}...`,
    }
  );
}
```

**Conditions:**
- Only for long tasks (not short tasks)
- Only if task has GitHub issue number
- Only if repo is available

**What happens:**
- Creates draft PR from agent workspace
- Links PR to GitHub issue
- PR title includes agent type and task title
- PR body includes agent and task info
- PR is marked as draft (needs review)

**If no changes detected:**
- Returns `null` (no PR created)
- Workflow continues (non-critical)

**If fails:**
- Error logged but workflow continues
- PR creation is non-critical

---

#### Step 6.3: Post Completion Comment ✅
**Activity:** `createIssueCommentActivity` (conditional)
**Purpose:** Notify GitHub that agent completed
**Timeout:** 5 minutes
**Retry:** 2 attempts

```typescript
if (githubRepo && githubIssueNumber) {
  const completionComment = buildCompletionComment({...});
  await createIssueCommentActivity(githubRepo, githubIssueNumber, completionComment);
}
```

**Comment includes:**
- Agent name and type
- Task title
- Mode (short vs long)
- PR information (if created)
- Agent response snippet

**Example comment:**
```
✅ **Agent Completed**

- Agent: Cursor Agent (cursor)
- Task: Fix login bug
- Mode: Short task (commit only)
- PR: not created (short task)
- Notes: Successfully fixed authentication issue by updating...
```

---

### Phase 7: Completion / المرحلة 7: الإكمال

#### Step 7.1: Return Success Result ✅
**Returns:**
```typescript
{
  success: true,
  sessionId: task.sessionId || null,
  response, // Agent response
  prInfo: prInfo || undefined, // PR info if created
}
```

**What happens:**
- Workflow completes successfully
- Returns all relevant information
- Session ID preserved for future tasks
- PR info included if PR was created

---

## Error Handling / معالجة الأخطاء

### Error Scenarios / سيناريوهات الخطأ

#### 1. Task Not Found
```typescript
if (!task) {
  return {
    success: false,
    sessionId: null,
    error: 'Task not found',
  };
}
```

#### 2. No Agent Found
```typescript
if (!agentId) {
  return {
    success: false,
    sessionId: null,
    error: `No suitable agent found: ${matchResult.reason}`,
  };
}
```

#### 3. Task Not Assigned
```typescript
if (!assignedTask || !assignedTask.assignedAgent) {
  return {
    success: false,
    sessionId: null,
    error: 'Task not assigned to agent',
  };
}
```

#### 4. General Errors
```typescript
catch (error: any) {
  // Update task state to blocked
  await updateTaskStateActivity(input.workspacePath, input.taskId, 'blocked');
  
  // Post error comment to GitHub
  if (githubRepo && githubIssueNumber) {
    await createIssueCommentActivity(githubRepo, githubIssueNumber, errorComment);
  }
  
  return {
    success: false,
    sessionId: null,
    error: error.message,
  };
}
```

**Error handling:**
- Task state set to "BLOCKED"
- Error comment posted to GitHub (if issue exists)
- Error logged in workflow
- Workflow returns error details

---

## Activity Timeouts / مهلات الأنشطة

| Activity | Timeout | Retry |
|----------|---------|-------|
| `getTaskActivity` | 1 minute | No |
| `matchAgentToTaskActivity` | 10 minutes | 2 attempts |
| `assignTaskActivity` | 1 minute | No |
| `updateTaskStateActivity` | 1 minute | No |
| `getTaskContextActivity` | 2 minutes | No |
| `getAgentWorkspaceActivity` | 5 minutes | No |
| `createAgentWorkspaceActivity` | 5 minutes | No |
| `createIssueCommentActivity` | 5 minutes | 2 attempts |
| `getAgentResponseActivity` | 10 minutes | 2 attempts |
| `createDraftPullRequestActivity` | 5 minutes | 2 attempts |
| `getProjectRepoActivity` | 5 minutes | 2 attempts |

**Total maximum time:** ~45 minutes (if all activities timeout)

**Typical execution time:** 2-15 minutes (most time in agent execution)

---

## Workflow States / حالات Workflow

### RUNNING
- Workflow is actively executing
- Activities are being called
- Agent may be processing

### COMPLETED
- All steps completed successfully
- Task state updated to TESTING
- PR created (if applicable)
- Comments posted to GitHub

### FAILED
- Error occurred during execution
- Task state set to BLOCKED
- Error comment posted (if GitHub issue exists)
- Error details in workflow result

### TIMED_OUT
- Activity exceeded timeout
- Workflow stopped
- Task may be in inconsistent state

---

## Key Features / الميزات الرئيسية

### 1. Agent Isolation
- Each agent gets own workspace
- Isolated from other agents
- Prevents conflicts

### 2. Session Continuity
- Can resume from previous session
- Uses `sessionId` if available
- Maintains agent context

### 3. Smart Task Classification
- Automatically determines short vs long tasks
- Different strategies for each type
- Optimizes workflow execution

### 4. GitHub Integration
- Posts start/completion comments
- Creates draft PRs for long tasks
- Links work to GitHub issues
- Non-blocking (continues if GitHub fails)

### 5. Knowledge Base Context
- Loads relevant context automatically
- Enhances agent prompt
- Improves agent understanding

### 6. Error Recovery
- Graceful error handling
- State updates on error
- GitHub notifications for errors
- Detailed error messages

---

## Monitoring / المراقبة

### View in Temporal UI
```
http://localhost:8080
```

**What to look for:**
1. Workflow execution timeline
2. Activity execution status
3. Activity inputs/outputs
4. Error details
5. Execution duration

### CLI Commands
```bash
# Analyze task execution
npm run cli task analyze <task-id>

# Check workflow status
npm run cli workflow status <workflow-id>

# View task details
npm run cli task show <task-id>
```

---

## Summary / الملخص

The `agentCoordinationWorkflow` orchestrates the complete agent execution lifecycle:

1. ✅ **Initialization** - Load task, determine type, get GitHub info
2. ✅ **Agent Matching** - Find and assign best agent
3. ✅ **Setup** - Create workspace, load context, build prompt
4. ✅ **Execution** - Run agent to process task
5. ✅ **Completion** - Update state, create PR, post comments
6. ✅ **Error Handling** - Graceful failure with notifications

**Total steps:** ~15 activities
**Typical duration:** 2-15 minutes
**Longest step:** Agent execution (up to 10 minutes)

This workflow ensures reliable, isolated, and well-monitored agent execution for tasks.
