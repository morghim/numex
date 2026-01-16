# Agent Coordination Workflow - Execution Flow / سير تنفيذ Agent Coordination Workflow

## Visual Flow Diagram / مخطط سير التنفيذ

```
┌─────────────────────────────────────────────────────────────────┐
│                    WORKFLOW START                               │
│              agentCoordinationWorkflow                          │
└────────────────────┬────────────────────────────────────────────┘
                     │
                     ▼
        ┌────────────────────────────┐
        │  PHASE 1: INITIALIZATION  │
        └────────────────────────────┘
                     │
        ┌────────────┴────────────┐
        ▼                         ▼
   [Get Task]              [Get GitHub Repo]
   Activity                 Activity (optional)
        │                         │
        └────────────┬────────────┘
                     ▼
        [Determine Task Type]
        [Build Plan]
                     │
                     ▼
        ┌────────────────────────────┐
        │  PHASE 2: AGENT MATCHING  │
        └────────────────────────────┘
                     │
        ┌────────────┴────────────┐
        ▼                         ▼
   [Match Agent]            [Assign Task]
   Activity                 Activity
        │                         │
        └────────────┬────────────┘
                     ▼
        [Update State → IN_PROGRESS]
        Activity
                     │
                     ▼
        ┌────────────────────────────┐
        │  PHASE 3: SETUP            │
        └────────────────────────────┘
                     │
        ┌────────────┴────────────┐
        ▼                         ▼
   [Get Context]          [Get/Create Workspace]
   Activity                Activity
        │                         │
        └────────────┬────────────┘
                     ▼
        [Build Enhanced Prompt]
                     │
                     ▼
        ┌────────────────────────────┐
        │  PHASE 4: GITHUB          │
        └────────────────────────────┘
                     │
        [Post Start Comment]
        Activity (optional)
                     │
                     ▼
        ┌────────────────────────────┐
        │  PHASE 5: EXECUTION        │
        └────────────────────────────┘
                     │
        [Execute Agent] ⏱️ (up to 10 min)
        Activity
                     │
                     ▼
        ┌────────────────────────────┐
        │  PHASE 6: POST-EXECUTION   │
        └────────────────────────────┘
                     │
        ┌────────────┴────────────┐
        ▼                         ▼
   [Update State → TESTING]  [Create Draft PR]
   Activity                 Activity (conditional)
        │                         │
        └────────────┬────────────┘
                     ▼
        [Post Completion Comment]
        Activity (optional)
                     │
                     ▼
        ┌────────────────────────────┐
        │  PHASE 7: COMPLETION       │
        └────────────────────────────┘
                     │
        [Return Success Result]
                     │
                     ▼
        ┌────────────────────────────┐
        │      WORKFLOW END          │
        └────────────────────────────┘
```

---

## Step-by-Step Breakdown / تفصيل خطوة بخطوة

### Phase 1: Initialization / التهيئة
```
1. getTaskActivity
   └─> Load task from database
   └─> Validate task exists
   
2. determineIsShortTask()
   └─> Check files, dependencies, description length
   └─> Classify as short or long task
   
3. buildPlanLines()
   └─> Create execution plan
   └─> Include context, files, commit style
   
4. getProjectRepoActivity (if issue exists)
   └─> Get GitHub repo from project
```

### Phase 2: Agent Matching / مطابقة الوكيل
```
5. matchAgentToTaskActivity
   └─> Analyze task requirements
   └─> Match against available agents
   └─> Return best agent ID
   
6. assignTaskActivity
   └─> Link task to agent in database
   
7. updateTaskStateActivity
   └─> Set task state to IN_PROGRESS
```

### Phase 3: Setup / الإعداد
```
8. getTaskContextActivity
   └─> Load knowledge base context
   └─> Get API docs, components, tests
   
9. Build Enhanced Prompt
   └─> Combine: prompt + context + workflow rules
   
10. getTaskActivity (second call)
    └─> Get agent details after assignment
    
11. getAgentWorkspaceActivity
    └─> Check for existing workspace
    
12. createAgentWorkspaceActivity (if needed)
    └─> Create isolated workspace for agent
```

### Phase 4: GitHub Integration / تكامل GitHub
```
13. createIssueCommentActivity (if issue exists)
    └─> Post "Agent Started" comment
    └─> Include agent, task, plan info
```

### Phase 5: Execution / التنفيذ
```
14. getAgentResponseActivity ⏱️ LONGEST STEP
    └─> Spawn agent process
    └─> Send enhanced prompt
    └─> Agent processes task
    └─> Agent commits changes
    └─> Return agent response
    └─> Timeout: 10 minutes
```

### Phase 6: Post-Execution / ما بعد التنفيذ
```
15. updateTaskStateActivity
    └─> Set task state to TESTING
    
16. createDraftPullRequestActivity (if long task)
    └─> Create draft PR from workspace
    └─> Link to GitHub issue
    
17. createIssueCommentActivity (if issue exists)
    └─> Post "Agent Completed" comment
    └─> Include PR info, agent response
```

### Phase 7: Completion / الإكمال
```
18. Return Result
    └─> success: true
    └─> sessionId
    └─> response
    └─> prInfo (if created)
```

---

## Activity Execution Order / ترتيب تنفيذ الأنشطة

```
1.  getTaskActivity                    [1 min]
2.  getProjectRepoActivity             [5 min] (optional)
3.  matchAgentToTaskActivity            [10 min] (retry: 2)
4.  assignTaskActivity                 [1 min]
5.  updateTaskStateActivity            [1 min]
6.  getTaskContextActivity              [2 min]
7.  getTaskActivity (2nd call)         [1 min]
8.  getAgentWorkspaceActivity          [5 min]
9.  createAgentWorkspaceActivity       [5 min] (if needed)
10. createIssueCommentActivity         [5 min] (optional, retry: 2)
11. getAgentResponseActivity ⏱️        [10 min] (retry: 2) LONGEST
12. updateTaskStateActivity            [1 min]
13. createDraftPullRequestActivity     [5 min] (conditional, retry: 2)
14. createIssueCommentActivity         [5 min] (optional, retry: 2)
```

**Total minimum time:** ~2 minutes (if all fast)
**Total maximum time:** ~45 minutes (if all timeout)
**Typical time:** 5-15 minutes (most time in agent execution)

---

## Decision Points / نقاط القرار

### Decision 1: Task Type
```
Is task short or long?
├─> Short: ≤1 file, no deps, <500 chars
│   └─> Strategy: Commit directly, no PR
└─> Long: More complex
    └─> Strategy: Create draft PR after commit
```

### Decision 2: Agent Matching
```
Agent found?
├─> Yes: Continue workflow
└─> No: Return error, stop workflow
```

### Decision 3: Workspace
```
Workspace exists?
├─> Yes: Use existing
└─> No: Create new
```

### Decision 4: PR Creation
```
Should create PR?
├─> Long task? ──┐
│                ├─> Yes: Create draft PR
└─> Has issue? ──┘
    └─> No: Skip PR creation
```

---

## Error Flow / سير الأخطاء

```
Error occurs?
├─> Catch error
├─> Update task state to BLOCKED
├─> Post error comment to GitHub (if issue exists)
└─> Return error result
    └─> success: false
    └─> error: error message
```

---

## Key Activities / الأنشطة الرئيسية

### Critical Path Activities (Must Succeed)
1. `getTaskActivity` - Load task
2. `matchAgentToTaskActivity` - Find agent
3. `assignTaskActivity` - Assign task
4. `getAgentResponseActivity` - Execute agent

### Optional Activities (Can Fail)
1. `getProjectRepoActivity` - GitHub repo
2. `createIssueCommentActivity` - GitHub comments
3. `createDraftPullRequestActivity` - PR creation

### Setup Activities
1. `getTaskContextActivity` - Load context
2. `createAgentWorkspaceActivity` - Create workspace

---

## Monitoring Points / نقاط المراقبة

### Check After Phase 2
- Task state should be IN_PROGRESS
- Agent should be assigned

### Check During Phase 5
- Agent workspace should exist
- Agent process should be running
- Check agent logs if available

### Check After Phase 6
- Task state should be TESTING
- PR should be created (if long task)
- GitHub comments should be posted

---

## Quick Reference / مرجع سريع

**Start workflow:**
```bash
npm run cli task start <task-id>
```

**Monitor workflow:**
```bash
npm run cli task analyze <task-id>
# Or
npm run cli workflow status <workflow-id>
```

**View in Temporal UI:**
```
http://localhost:8080
```

**Check task:**
```bash
npm run cli task show <task-id>
```

---

For detailed information, see `docs/AGENT_COORDINATION_WORKFLOW.md`
