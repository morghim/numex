# GitHub Project Backlog Utilities
# أدوات إضافة المهام إلى الـ Backlog في GitHub Projects

**Date:** 2026-01-14  
**Status:** ✅ **IMPLEMENTED**

---

## Overview / نظرة عامة

### English
Utilities for adding tasks to the backlog on GitHub Projects. This includes creating issues, adding them to projects, and setting their status to backlog.

### Arabic
أدوات لإضافة المهام إلى الـ backlog في GitHub Projects. يتضمن ذلك إنشاء القضايا وإضافتها إلى المشاريع وتعيين حالتها إلى backlog.

---

## Implementation / التنفيذ

### 1. GitHub CLI Service Updates (`src/services/github-cli.service.ts`)

**New Methods:**
- ✅ `addIssueToProject()` - Add issue to GitHub Project
- ✅ `getProjectFields()` - Get project fields (to find status field)
- ✅ `setItemToBacklog()` - Set project item status to backlog

### 2. Backlog Service (`src/services/github-project-backlog.service.ts`)

**New Service with Methods:**
- ✅ `createIssueAndAddToBacklog()` - Create issue and add to backlog
- ✅ `addExistingIssueToBacklog()` - Add existing issue to backlog
- ✅ `addMultipleTasksToBacklog()` - Add multiple tasks at once
- ✅ `moveItemToBacklog()` - Move existing item to backlog
- ✅ `getBacklogItems()` - List all items in backlog

### 3. CLI Commands (`src/cli/commands/backlog.commands.ts`)

**New Commands:**
- ✅ `backlog add` - Add task to backlog
- ✅ `backlog list` - List backlog items
- ✅ `backlog move` - Move item to backlog
- ✅ `backlog add-multiple` - Add multiple tasks from file

---

## Usage / الاستخدام

### 1. Add New Task to Backlog

```bash
npm run cli backlog add \
  --workspace /home/github/numrh-platform \
  --title "Add payment API endpoint" \
  --body "Implement payment provider configuration API" \
  --labels "backend,api"
```

### 2. Add Existing Issue to Backlog

```bash
npm run cli backlog add \
  --workspace /home/github/numrh-platform \
  --issue 123
```

### 3. List Backlog Items

```bash
npm run cli backlog list \
  --workspace /home/github/numrh-platform
```

### 4. Move Item to Backlog

```bash
npm run cli backlog move <item-id> \
  --workspace /home/github/numrh-platform
```

### 5. Add Multiple Tasks

**Create tasks.json:**
```json
[
  {
    "title": "Add payment API",
    "body": "Implement payment provider API",
    "labels": ["backend"]
  },
  {
    "title": "Add payment UI",
    "body": "Implement payment selection UI",
    "labels": ["frontend"]
  }
]
```

**Run:**
```bash
npm run cli backlog add-multiple \
  --workspace /home/github/numrh-platform \
  --file tasks.json
```

---

## Features / المميزات

### ✅ Create Issues
- Create new GitHub issues
- Set title, body, and labels
- Auto-assign issue numbers

### ✅ Add to Project
- Add issues to GitHub Projects
- Automatically link to project

### ✅ Set to Backlog
- Automatically set status to backlog
- Finds status field automatically
- Handles different field names (status, state)

### ✅ Batch Operations
- Add multiple tasks at once
- Rate limiting protection
- Error handling per task

### ✅ List Backlog
- List all items in backlog
- Filter by status field
- JSON output support

---

## How It Works / كيف يعمل

### Flow for Adding New Task / التدفق لإضافة مهمة جديدة

```
1. Create GitHub Issue
   ↓
2. Get Issue Content ID
   ↓
3. Add Issue to GitHub Project
   ↓
4. Get Project Fields (find status field)
   ↓
5. Find Backlog Option in Status Field
   ↓
6. Set Item Status to Backlog
   ↓
7. ✅ Task in Backlog
```

### Flow for Existing Issue / التدفق للقضية الموجودة

```
1. Get Issue Details
   ↓
2. Add Issue to GitHub Project
   ↓
3. Set Item Status to Backlog
   ↓
4. ✅ Task in Backlog
```

---

## API Methods / طرق API

### GitHub CLI Service

```typescript
// Add issue to project
await githubCLI.addIssueToProject(projectId, issueId);

// Get project fields
await githubCLI.getProjectFields(projectId);

// Set item to backlog
await githubCLI.setItemToBacklog(projectId, itemId);
```

### Backlog Service

```typescript
// Create issue and add to backlog
await githubProjectBacklogService.createIssueAndAddToBacklog({
  projectId: 'project-id',
  repo: 'owner/repo',
  issueNumber: 0, // Auto-assigned
  title: 'Task title',
  body: 'Task description',
  labels: ['label1', 'label2'],
});

// Add existing issue to backlog
await githubProjectBacklogService.addExistingIssueToBacklog(
  projectId,
  repo,
  issueNumber
);

// Get backlog items
const items = await githubProjectBacklogService.getBacklogItems(projectId);
```

---

## Error Handling / معالجة الأخطاء

### Common Errors / الأخطاء الشائعة

1. **Project ID Not Configured**
   - Error: "GitHub Project ID not configured"
   - Solution: Configure project ID using `project update` command

2. **Status Field Not Found**
   - Error: "Could not find status field in project"
   - Solution: Ensure project has a status/state field

3. **Backlog Option Not Found**
   - Error: "Could not find backlog option"
   - Solution: Ensure status field has "backlog" or "todo" option

4. **Issue Already in Project**
   - Handled gracefully
   - Will still set to backlog if not already

---

## Testing / الاختبار

### Test Script
```bash
tsx scripts/test-backlog-utils.ts
```

### Manual Testing
1. Add single task: `backlog add --title "Test"`
2. List backlog: `backlog list`
3. Verify in GitHub UI

---

## Examples / أمثلة

### Example 1: Add Feature Task

```bash
npm run cli backlog add \
  --workspace /home/github/numrh-platform \
  --title "Add payment provider selection" \
  --body "Allow users to select payment provider in dashboard" \
  --labels "frontend,feature"
```

**Result:**
- ✅ Issue created: #456
- ✅ Added to project
- ✅ Status: Backlog

### Example 2: Add Bug Task

```bash
npm run cli backlog add \
  --workspace /home/github/numrh-platform \
  --title "Fix payment calculation error" \
  --body "Payment total is incorrect for multiple items" \
  --labels "bug,backend"
```

**Result:**
- ✅ Issue created: #457
- ✅ Added to project
- ✅ Status: Backlog

### Example 3: Batch Add Tasks

**tasks.json:**
```json
[
  {
    "title": "Add unit tests",
    "body": "Add tests for payment service",
    "labels": ["testing"]
  },
  {
    "title": "Update documentation",
    "body": "Update API documentation",
    "labels": ["documentation"]
  }
]
```

**Command:**
```bash
npm run cli backlog add-multiple \
  --workspace /home/github/numrh-platform \
  --file tasks.json
```

**Result:**
- ✅ 2 issues created
- ✅ Both added to project
- ✅ Both in backlog

---

## Summary / الملخص

**English:**
Utilities for adding tasks to GitHub Project backlog have been implemented. The system can:

- ✅ Create new issues and add to backlog
- ✅ Add existing issues to backlog
- ✅ Add multiple tasks at once
- ✅ Move items to backlog
- ✅ List backlog items

**Arabic:**
تم تنفيذ أدوات لإضافة المهام إلى الـ backlog في GitHub Projects. يمكن للنظام:

- ✅ إنشاء قضايا جديدة وإضافتها إلى الـ backlog
- ✅ إضافة القضايا الموجودة إلى الـ backlog
- ✅ إضافة مهام متعددة دفعة واحدة
- ✅ نقل العناصر إلى الـ backlog
- ✅ عرض عناصر الـ backlog

---

**Status:** ✅ **IMPLEMENTED**  
**Commands:** ✅ **Available via CLI**
