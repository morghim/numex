# Task Not Found - Solution / حل مشكلة "Task Not Found"

## Problem / المشكلة

When running `npm run cli task analyze <task-id>`, you get:
```
Task not found
```

## Solution / الحل

The command now shows helpful information when a task is not found:

### 1. Lists Available Tasks / يعرض المهام المتاحة

When task is not found, the command will:
- ✅ Show all available tasks in the workspace
- ✅ Display task IDs, states, and titles
- ✅ Suggest similar task IDs if found
- ✅ Provide helpful commands

### 2. Find Task ID / العثور على معرف المهمة

**Method 1: List all tasks**
```bash
npm run cli task list --workspace <workspace-path>
```

**Method 2: Status command**
```bash
npm run cli status tasks
```

**Method 3: Use analyze command (it will show available tasks)**
```bash
npm run cli task analyze <wrong-task-id>
# The error message will show all available tasks
```

### 3. Common Issues / المشاكل الشائعة

#### Issue 1: Wrong Workspace Path
```bash
# Check current workspace
npm run cli project list

# Use correct workspace
npm run cli task analyze <task-id> --workspace <correct-path>
```

#### Issue 2: Task ID Typo
```bash
# The analyze command now shows similar task IDs
# Look for suggestions in the error message
```

#### Issue 3: No Tasks in Workspace
```bash
# Check if workspace has tasks
npm run cli status tasks

# If empty, tasks might be in different workspace
npm run cli project list
```

## Example / مثال

### Before (Old Behavior)
```bash
$ npm run cli task analyze abc123
❌ Task not found
```

### After (New Behavior)
```bash
$ npm run cli task analyze abc123
❌ Task "abc123" not found in workspace: /path/to/workspace

💡 Available tasks in this workspace:
   Found 5 task(s). Showing first 5:
   - def456789012 | IN_PROGRESS | Fix login bug
   - ghi789012345 | BACKLOG | Add user profile
   - jkl012345678 | TESTING | Update API docs
   - mno345678901 | DONE | Fix typo in README
   - pqr678901234 | BACKLOG | Implement search

🔍 Similar task IDs found:
   - abc123def456 | Test task

📝 To analyze a task:
   npm run cli task analyze <task-id> --workspace /path/to/workspace
```

## Quick Commands / أوامر سريعة

```bash
# List all tasks
npm run cli task list

# List tasks in specific workspace
npm run cli task list --workspace ./workspaces/my-project

# Show task details (also shows available tasks if not found)
npm run cli task show <task-id>

# Analyze task (shows available tasks if not found)
npm run cli task analyze <task-id>

# Status overview
npm run cli status all
```

## Tips / نصائح

1. **Always check workspace path** - Tasks are workspace-specific
2. **Use task list first** - See all available task IDs
3. **Copy task ID exactly** - Task IDs are case-sensitive
4. **Check similar IDs** - The error message suggests similar task IDs
