# Task Analysis - Quick Reference / مرجع سريع لتحليل المهام

## 🚀 Quick Start / البدء السريع

```bash
# Analyze all steps for a task
npm run cli task analyze <task-id>
```

This command shows:
- ✅ Task information (state, agent, dependencies)
- ✅ Workflow status and execution details
- ✅ Agent workspace information
- ✅ GitHub integration status
- ✅ Step-by-step execution summary

---

## 📋 All Analysis Methods / جميع طرق التحليل

### 1. Task Analysis (NEW) ⭐
```bash
npm run cli task analyze <task-id>
```
**Best for:** Quick overview of all execution steps

### 2. Task Details
```bash
npm run cli task show <task-id>
```
**Best for:** Full task metadata

### 3. Workflow Status
```bash
npm run cli workflow status <workflow-id>
```
**Best for:** Workflow execution status

### 4. Temporal UI
```
http://localhost:8080
```
**Best for:** Detailed step-by-step execution history

### 5. Status Commands
```bash
npm run cli status tasks
npm run cli status all
```
**Best for:** Overview of all tasks

---

## 🔍 Execution Steps / خطوات التنفيذ

1. ✅ **Task Created** - Task initialized
2. ✅ **Agent Matched** - Agent selected for task
3. ✅ **Task Assigned** - Agent assigned to task
4. ✅ **State: IN_PROGRESS** - Agent starts working
5. ✅ **Workspace Created** - Agent workspace ready
6. ✅ **Agent Executed** - Agent processes task
7. ✅ **State: TESTING** - Work completed
8. ✅ **PR Created** (if long task) - Draft PR created
9. ✅ **GitHub Comment** - Progress posted

---

## 📊 Example Workflow / مثال على السير

```bash
# 1. Start task
npm run cli task start abc123
# → Workflow ID: task-abc123-1704067200000

# 2. Analyze immediately
npm run cli task analyze abc123

# 3. Monitor workflow
npm run cli workflow status task-abc123-1704067200000

# 4. Check in Temporal UI
# → http://localhost:8080

# 5. After completion, analyze again
npm run cli task analyze abc123
```

---

## 🛠️ Troubleshooting / حل المشاكل

**Task stuck?**
```bash
npm run cli workflow status <workflow-id>
# Check Temporal UI for errors
```

**No workflow found?**
```bash
npm run cli task analyze <task-id>
# Shows workflow ID pattern to search
```

**Check all tasks:**
```bash
npm run cli status tasks
npm run cli status all
```

---

## 📚 Full Documentation

See `docs/TASK_ANALYSIS_GUIDE.md` for complete guide.
