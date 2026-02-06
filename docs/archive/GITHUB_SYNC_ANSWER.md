# Why GitHub Issues Don't Update - Answer
# لماذا لا تتحدث قضايا GitHub - الإجابة

**Date:** 2026-01-15

---

## Answer / الإجابة

### English
**The GitHub issues don't update automatically because:**
1. ❌ The `syncToGitHub()` method exists but is **not fully implemented** (it just logs, doesn't actually update GitHub)
2. ❌ There's **no automatic sync hook** when task state changes locally
3. ⚠️ The project may not have GitHub Project ID configured

### Arabic
**قضايا GitHub لا تتحدث تلقائياً لأن:**
1. ❌ دالة `syncToGitHub()` موجودة لكنها **غير مكتملة** (تسجل فقط، لا تحدث GitHub فعلياً)
2. ❌ لا يوجد **ربط تلقائي للمزامنة** عند تغيير حالة المهمة محلياً
3. ⚠️ المشروع قد لا يحتوي على GitHub Project ID مُكوّن

---

## What I Just Implemented / ما تم تنفيذه للتو

### 1. ✅ Created GitHub Sync Service
- **File:** `src/services/github-sync.service.ts`
- **Function:** `syncTaskStateToGitHub()`
- **Features:**
  - Maps local states to GitHub status
  - Gets project fields automatically
  - Updates GitHub project item status

### 2. ✅ Added Auto-Sync Hook
- **File:** `src/services/task.service.ts`
- **Change:** When `updateTaskState()` is called, it now automatically syncs to GitHub
- **Behavior:** Syncs asynchronously (doesn't block if GitHub sync fails)

### 3. ✅ State Mapping
- `BACKLOG` → "Backlog"
- `READY` → "In Progress"
- `IN_PROGRESS` → "In Progress"
- `TESTING` → "In Review"
- `DONE` → "Done"
- `BLOCKED` → "Blocked"

---

## How to Use / كيفية الاستخدام

### Option 1: Automatic (Now Enabled)
**When you update task state, it will automatically sync:**
```bash
npm run cli task move <task-id> -- --workspace <path> --state IN_PROGRESS
```
**This will now automatically sync to GitHub!**

### Option 2: Manual Sync
**Sync specific tasks manually:**
```bash
tsx scripts/sync-task-to-github.ts
```

### Option 3: Sync All Tasks
**Sync all IN_PROGRESS and READY tasks:**
```bash
tsx scripts/sync-task-to-github.ts
```

---

## Requirements / المتطلبات

### 1. GitHub Project ID Must Be Configured
```bash
npm run cli project update \
  --workspace /home/github/numrh-platform \
  --github-project-id PVT_kwHOBGK2Jc4BMoCp
```

### 2. Tasks Must Have githubItemId
- Tasks synced from GitHub will have `githubItemId`
- Tasks created manually may not have it

### 3. GitHub Project Must Have Status Field
- The project needs a "Status" or "State" field
- With options matching the state mapping

---

## Next Steps / الخطوات التالية

### 1. Configure Project ID
```bash
npm run cli project update \
  --workspace /home/github/numrh-platform \
  --github-project-id PVT_kwHOBGK2Jc4BMoCp
```

### 2. Sync Current Tasks
```bash
tsx scripts/sync-task-to-github.ts
```

### 3. Test Auto-Sync
```bash
# Update a task state - it should auto-sync now
npm run cli task move <task-id> -- --workspace /home/github/numrh-platform --state IN_PROGRESS
```

---

## Summary / الملخص

**Why it wasn't working:**
- ❌ `syncToGitHub()` was incomplete
- ❌ No auto-sync hook

**What I fixed:**
- ✅ Implemented proper `syncTaskStateToGitHub()`
- ✅ Added auto-sync in `updateTaskState()`
- ✅ Created state mapping

**What you need to do:**
1. Configure GitHub Project ID
2. Sync existing tasks
3. Future state changes will auto-sync!

---

**Status:** ✅ **IMPLEMENTED**  
**Next:** Configure project ID and sync
