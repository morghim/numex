# Automatic PR Creation After Agent Work
# إنشاء PR تلقائي بعد اكتمال عمل الوكيل

**Date:** 2026-01-14  
**Status:** ✅ **IMPLEMENTED**

---

## Answer to Your Question / إجابة على سؤالك

### English
**Yes! Now every agent automatically creates a draft pull request after completing their code changes.** The system has been updated to automatically create a draft PR when an agent finishes working on a task.

### Arabic
**نعم! الآن كل وكيل ينشئ تلقائياً طلب سحب (Pull Request) كمسودة بعد إكمال تغييرات الكود.** تم تحديث النظام لإنشاء PR كمسودة تلقائياً عند انتهاء الوكيل من العمل على مهمة.

---

## How It Works / كيف يعمل

### Workflow / التدفق

```
1. Agent Assigned to Task
   ↓
2. Agent Works in Isolated Workspace
   ↓
3. Agent Completes Code Changes
   ↓
4. ✅ AUTOMATIC: Draft PR Created
   ↓
5. PR Linked to GitHub Issue
   ↓
6. Task State Updated to "testing"
```

### PR Creation Process / عملية إنشاء PR

1. **After Agent Completes Work:**
   - ✅ System checks if task has GitHub issue number
   - ✅ System checks if there are changes in agent workspace
   - ✅ Creates new branch from issue number
   - ✅ Commits all changes
   - ✅ Pushes branch to GitHub
   - ✅ Creates draft PR
   - ✅ Links PR to GitHub issue via comment

2. **PR Details:**
   - **Title:** `[Draft] {agentType} - {taskTitle}`
   - **Body:** Includes agent name, task description, and changed files
   - **Status:** Draft (ready for review)
   - **Base Branch:** `main` (or configured base branch)
   - **Head Branch:** `issue-{issueNumber}-{timestamp}`

---

## Implementation Details / تفاصيل التنفيذ

### 1. Updated Workflow (`src/temporal/workflows/agent-coordination.workflow.ts`)

**Changes:**
- ✅ Added PR creation after agent completes work
- ✅ Uses agent workspace path for PR creation
- ✅ Links PR to GitHub issue
- ✅ Handles errors gracefully (doesn't fail workflow)

**Code:**
```typescript
// After agent completes work
const response = await getAgentResponseActivity(...);

// Create draft pull request
if (task.githubIssueNumber) {
  prInfo = await createDraftPullRequestActivity(
    project.project.githubRepo,
    task.githubIssueNumber,
    agentWorkspacePath,
    {
      title: `[Draft] ${agent.type} - ${task.title}`,
      body: `This PR addresses issue #${task.githubIssueNumber}...`,
    }
  );
}
```

### 2. GitHub Activity (`src/temporal/activities/github.activities.ts`)

**New Activity:**
```typescript
createDraftPullRequestActivity(
  repo: string,
  issueNum: number,
  workspacePath: string,
  options?: { title?: string; body?: string; baseBranch?: string; }
)
```

### 3. GitHub Service (`src/services/github.ts`)

**Existing Method:**
- `createDraftPullRequest()` - Creates draft PR with:
  - Branch creation
  - Change detection
  - Commit and push
  - PR creation via GitHub CLI
  - Issue linking via comment

---

## PR Creation Flow / تدفق إنشاء PR

### Step-by-Step / خطوة بخطوة

1. **Check for Changes:**
   ```typescript
   const hasChanges = await this.hasUncommittedChanges(workspacePath);
   if (!hasChanges) {
     return null; // No PR created
   }
   ```

2. **Create Branch:**
   ```typescript
   const branchName = `issue-${issueNum}-${Date.now()}`;
   await execCommand(`git checkout -b ${branchName}`);
   ```

3. **Stage and Commit:**
   ```typescript
   await execCommand(`git add -A`);
   await execCommand(`git commit -m "${commitMessage}"`);
   ```

4. **Push Branch:**
   ```typescript
   await execCommand(`git push -u origin ${branchName}`);
   ```

5. **Create Draft PR:**
   ```typescript
   await execCommand(`gh pr create --draft --title "${title}" --body "${body}" --base main --head ${branchName}`);
   ```

6. **Link to Issue:**
   ```typescript
   await this.postComment(repo, issueNum, `🔗 **Pull Request Created**\n\nPR: ${prUrl}`);
   ```

---

## PR Format / تنسيق PR

### Title / العنوان
```
[Draft] {agentType} - {taskTitle}
```

**Examples:**
- `[Draft] backend - Add payment provider configuration API endpoint`
- `[Draft] frontend - Implement payment provider selection UI`
- `[Draft] qa - Add unit tests for payment service`

### Body / المحتوى
```markdown
## Description

This PR addresses issue #{issueNumber}.

**Agent:** {agentName} ({agentType})
**Task:** {taskTitle}

**Note:** This is a draft PR created automatically. Please review and mark as ready when appropriate.

### Changed Files ({count}):
- `file1.ts`
- `file2.tsx`
- ...

---

*This PR was created automatically by the OpenCode GitHub Bridge.*
```

---

## Features / المميزات

### ✅ Automatic Creation
- PRs created automatically after agent work
- No manual intervention required
- Integrated into workflow

### ✅ Draft Status
- All PRs created as drafts
- Ready for review when appropriate
- Can be marked as ready manually

### ✅ Issue Linking
- PRs automatically linked to GitHub issues
- Comments added to issues with PR links
- Easy to track PRs from issues

### ✅ Change Detection
- Only creates PR if there are changes
- Detects uncommitted changes
- Lists changed files in PR description

### ✅ Error Handling
- Graceful error handling
- Doesn't fail workflow if PR creation fails
- Logs errors for debugging

---

## Example / مثال

### Scenario / السيناريو

1. **Task Created:**
   - Issue: #123
   - Title: "Add payment provider configuration API endpoint"
   - Assigned to: Backend Agent

2. **Agent Works:**
   - Creates isolated workspace
   - Modifies files: `src/api/payment.ts`, `src/config/providers.ts`
   - Completes implementation

3. **PR Created Automatically:**
   - Branch: `issue-123-1768481135730`
   - PR Title: `[Draft] backend - Add payment provider configuration API endpoint`
   - PR #456: `https://github.com/owner/repo/pull/456`
   - Linked to issue #123

4. **Result:**
   - ✅ Draft PR ready for review
   - ✅ All changes committed and pushed
   - ✅ Issue updated with PR link
   - ✅ Task state: "testing"

---

## Configuration / الإعدادات

### Base Branch
- Default: `main`
- Configurable via options: `baseBranch: 'develop'`

### Branch Naming
- Format: `issue-{issueNumber}-{timestamp}`
- Example: `issue-123-1768481135730`

### PR Title
- Format: `[Draft] {agentType} - {taskTitle}`
- Customizable via options

---

## Testing / الاختبار

### Test Script
```bash
tsx scripts/test-pr-creation.ts
```

### Manual Test
1. Assign task to agent
2. Agent completes work
3. Check GitHub for draft PR
4. Verify PR is linked to issue

---

## Current Status / الحالة الحالية

### ✅ Implemented Features

1. **Automatic PR Creation** ✅
   - After agent completes work
   - From agent workspace
   - Linked to GitHub issue

2. **Draft PRs** ✅
   - All PRs created as drafts
   - Ready for review when appropriate

3. **Change Detection** ✅
   - Only creates PR if changes exist
   - Lists changed files

4. **Error Handling** ✅
   - Graceful failures
   - Doesn't break workflow

### 📊 Workflow Integration

**Before:**
```
Agent Work → Task State: "testing"
```

**After:**
```
Agent Work → Draft PR Created → Task State: "testing"
```

---

## Commands / الأوامر

### Test PR Creation
```bash
tsx scripts/test-pr-creation.ts
```

### View PRs
```bash
# Via GitHub CLI
gh pr list --repo owner/repo --draft

# Via GitHub Web
# Navigate to repository → Pull requests → Drafts
```

---

## Summary / الملخص

**English:**
Yes, every agent now automatically creates a draft pull request after completing their code changes! The system has been updated to:

- ✅ Create draft PRs automatically after agent work
- ✅ Link PRs to GitHub issues
- ✅ Include agent and task information in PR
- ✅ Handle errors gracefully
- ✅ Only create PRs when there are changes

**Arabic:**
نعم، كل وكيل الآن ينشئ تلقائياً طلب سحب كمسودة بعد إكمال تغييرات الكود! تم تحديث النظام لـ:

- ✅ إنشاء PRs كمسودات تلقائياً بعد عمل الوكيل
- ✅ ربط PRs بقضايا GitHub
- ✅ تضمين معلومات الوكيل والمهمة في PR
- ✅ معالجة الأخطاء بشكل سلس
- ✅ إنشاء PRs فقط عند وجود تغييرات

---

**Status:** ✅ **IMPLEMENTED**  
**Answer:** ✅ **YES - Every agent creates draft PR after completing changes**
