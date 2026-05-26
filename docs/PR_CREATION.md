# Pull Request Creation Feature / ميزة إنشاء Pull Request

## Overview / نظرة عامة

The system now intelligently creates draft pull requests when work is completed or when explicitly requested. PRs are automatically linked to issues with detailed comments.

النظام الآن ينشئ تلقائياً pull requests كمسودات عند اكتمال العمل أو عند الطلب الصريح. يتم ربط PRs تلقائياً بالـ issues مع تعليقات تفصيلية.

## Features / الميزات

### 1. Intelligent PR Detection / الكشف الذكي للـ PR

The system automatically detects when a PR should be created based on:

- **Agent response keywords**: "create pr", "done", "finished", "completed", etc.
- **User comments**: Explicit requests like "create pull request" or "make a pr"
- **Work completion**: When agent indicates task is complete

### 2. Automatic PR Creation / إنشاء PR تلقائي

When triggered, the system:

1. ✅ Checks if PR already exists for the issue
2. ✅ Verifies there are uncommitted changes
3. ✅ Creates a new branch from the snapshot workspace
4. ✅ Commits all changes
5. ✅ Pushes branch to remote
6. ✅ Creates draft PR linked to the issue
7. ✅ Posts comment on issue with PR link

### 3. Manual PR Creation / إنشاء PR يدوي

Users can explicitly request PR creation by commenting:

- `create pr`
- `create pull request`
- `make pr`
- `open pr`

## Usage / الاستخدام

### Automatic PR Creation / إنشاء PR تلقائي

When the agent completes work and responds with completion keywords, a PR is automatically created:

```
User: Fix the login bug
Agent: ✅ Fixed the login bug. All tests passing. Ready for review.
→ System creates draft PR automatically
```

### Manual PR Creation / إنشاء PR يدوي

Comment on the issue:

```
create pr
```

or

```
create pull request
```

The system will:
- Check for changes
- Create branch and commit
- Push and create draft PR
- Link PR to issue

## PR Details / تفاصيل PR

### PR Title / عنوان PR

Default format: `[Draft] Fix for issue #123`

### PR Body / محتوى PR

Includes:
- Link to the issue
- List of changed files
- Note that it's a draft PR
- Auto-created by OpenCode GitHub Bridge

### PR Linking / ربط PR

- PR is automatically linked to the issue via comment
- Comment includes PR URL and changed files list
- Issue shows "Linked pull requests" section

## Configuration / الإعدادات

### Base Branch / الفرع الأساسي

Default: `main`

Can be configured via options:
```typescript
await githubService.createDraftPullRequest(repo, issueNum, workspacePath, {
  baseBranch: 'develop', // Custom base branch
});
```

### Branch Naming / تسمية الفرع

Default format: `issue-{issueNum}-{timestamp}`

Example: `issue-123-1705123456789`

## Error Handling / معالجة الأخطاء

### No Changes / لا توجد تغييرات

If there are no uncommitted changes:
- System logs: "No uncommitted changes found"
- Returns `null` (no PR created)
- Posts comment explaining no changes

### PR Already Exists / PR موجود بالفعل

If PR already exists for the issue:
- System detects existing PR
- Returns existing PR info
- Does not create duplicate

### Git Errors / أخطاء Git

If git operations fail:
- Error is logged
- Comment posted to issue explaining error
- Process continues (non-fatal)

## Code Structure / هيكل الكود

### GitHubService Methods / دوال GitHubService

```typescript
// Check for existing PR
getExistingPR(repo, issueNum): Promise<PullRequestInfo | null>

// Check for uncommitted changes
hasUncommittedChanges(workspacePath): Promise<boolean>

// Get changed files
getChangedFiles(workspacePath): Promise<string[]>

// Create draft PR
createDraftPullRequest(repo, issueNum, workspacePath, options): Promise<PullRequestInfo | null>

// Check if should create PR
shouldCreatePR(responseText, userComment?): boolean
```

### Integration Points / نقاط التكامل

1. **Issue Comment Handler** (`handleIssueComment`):
   - Detects explicit PR requests
   - Triggers PR creation after agent response

2. **Agent Response Processing**:
   - Analyzes response for completion keywords
   - Automatically creates PR if detected

## Example Flow / مثال على التدفق

```
1. User opens issue: "Fix login bug"
2. Agent starts working in snapshot
3. Agent makes changes
4. User comments: "create pr"
   OR
   Agent responds: "Done! Ready for review"
5. System detects PR request
6. System creates branch: issue-123-1234567890
7. System commits changes
8. System pushes branch
9. System creates draft PR
10. System posts comment on issue with PR link
```

## Keywords / الكلمات المفتاحية

The system detects these keywords (case-insensitive):

- `create pull request`
- `create pr`
- `open pull request`
- `open pr`
- `draft pull request`
- `draft pr`
- `ready for review`
- `work is complete`
- `task is done`
- `finished`
- `completed`
- `done`
- `create a pr`
- `make a pr`
- `submit pr`

## Best Practices / أفضل الممارسات

1. **Review Before Merging**: All PRs are created as drafts - review before marking ready
2. **Snapshot Workspace**: PRs are created from snapshot, original repo is protected
3. **Explicit Requests**: Use explicit PR requests for better control
4. **Check Changes**: System verifies changes exist before creating PR

## Troubleshooting / استكشاف الأخطاء

### PR Not Created / PR لم يتم إنشاؤه

**Check:**
1. Are there uncommitted changes? (`git status`)
2. Is git remote configured? (`git remote -v`)
3. Check logs for errors
4. Verify snapshot workspace exists

### PR Created But Not Linked / PR تم إنشاؤه لكن غير مربوط

**Check:**
1. PR comment should appear on issue
2. Check if comment posting failed (non-fatal)
3. Manually link PR if needed: `Closes #123`

### Branch Push Failed / فشل دفع الفرع

**Check:**
1. Git remote URL is correct
2. Authentication is set up (`gh auth status`)
3. Branch name doesn't conflict
4. Network connectivity

## Future Enhancements / تحسينات مستقبلية

- [ ] Auto-detect base branch from repo
- [ ] Support for custom PR templates
- [ ] PR review request automation
- [ ] PR status updates on issue
- [ ] Multiple PRs per issue support
- [ ] PR description from agent response
