# Why GitHub Issues Don't Update Automatically
# لماذا لا تتحدث قضايا GitHub تلقائياً

**Date:** 2026-01-15  
**Issue:** Task state changes in local database but not synced to GitHub

---

## Problem / المشكلة

**Current Situation:**
- ✅ Tasks are created and updated locally in SQLite database
- ✅ Task states change (BACKLOG → IN_PROGRESS → TESTING → DONE)
- ❌ **GitHub issues/project items are NOT updated automatically**
- ❌ `syncToGitHub` method exists but is **not fully implemented** (just logs, doesn't actually update)

---

## Why It's Not Working / لماذا لا يعمل

### 1. **Missing Implementation**
The `syncToGitHub` method in `src/services/sync.service.ts` has a TODO comment:
```typescript
// TODO: Implement field ID mapping and actual update
console.log(`Would update GitHub item ${task.githubItemId} with state: ${task.state}`);
```

**It doesn't actually update GitHub!**

### 2. **No Automatic Sync Hook**
When `taskService.updateTaskState()` is called, there's no automatic call to sync to GitHub.

**Current flow:**
```
Task State Changed Locally
  ↓
✅ Updated in SQLite database
  ↓
❌ NO sync to GitHub
```

**Should be:**
```
Task State Changed Locally
  ↓
✅ Updated in SQLite database
  ↓
✅ Auto-sync to GitHub Project
  ↓
✅ GitHub issue status updated
```

---

## What Needs to Be Done / ما يجب عمله

### 1. **Implement syncToGitHub Properly**
- Get GitHub Project field IDs (status field)
- Map local task states to GitHub status options
- Update GitHub project item field using `githubCLI.updateItemField()`

### 2. **Add Auto-Sync Hook**
- When `taskService.updateTaskState()` is called
- Automatically call `syncService.syncToGitHub()`
- Handle errors gracefully (don't fail if GitHub sync fails)

### 3. **State Mapping**
Map local states to GitHub status:
- `BACKLOG` → "Backlog" or "Todo"
- `READY` → "Ready" or "In Progress"
- `IN_PROGRESS` → "In Progress"
- `TESTING` → "In Review" or "Testing"
- `DONE` → "Done"
- `BLOCKED` → "Blocked"

---

## Current Code Status / حالة الكود الحالي

### ✅ What Exists:
- `syncToGitHub()` method (incomplete)
- `updateItemField()` in GitHub CLI service
- `getProjectFields()` method (to find field IDs)

### ❌ What's Missing:
- Actual implementation of `syncToGitHub()`
- Field ID mapping logic
- State mapping logic
- Auto-sync hook in `updateTaskState()`

---

## Solution / الحل

**Two approaches:**

### Approach 1: Manual Sync (Current)
```bash
npm run cli sync to-github -- --workspace <path> --task-id <id>
```
**Problem:** Requires manual execution

### Approach 2: Automatic Sync (Needed)
When task state changes → automatically sync to GitHub

**Implementation needed:**
1. Complete `syncToGitHub()` implementation
2. Add sync call in `updateTaskState()`
3. Add field ID caching/mapping

---

## Summary / الملخص

**Why GitHub doesn't update:**
- ❌ `syncToGitHub()` is not implemented (just logs)
- ❌ No automatic sync when task state changes
- ❌ Field ID mapping not implemented

**What needs to happen:**
- ✅ Implement `syncToGitHub()` properly
- ✅ Add auto-sync hook
- ✅ Map states correctly

---

**Status:** ⚠️ **FEATURE INCOMPLETE**  
**Action Required:** Implement GitHub sync functionality
