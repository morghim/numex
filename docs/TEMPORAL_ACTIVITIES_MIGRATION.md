# Temporal Activities Migration

## Overview

Migrated webhook server functions to Temporal activities for better reliability, retry handling, and observability.

## Completed Activities

### GitHub Activities (`src/temporal/activities/github.activities.ts`)

1. **`createPRCheckoutWorktreeActivity`**
   - Creates git worktree and checks out PR branch
   - Handles branch conflicts when PR branch is already checked out
   - Replaces: `createPRCheckoutSnapshot()` in webhook-server.ts

2. **`getPRDiffLineMapActivity`**
   - Fetches PR diff and returns map of filename -> line numbers
   - Handles pagination and binary files
   - Replaces: `getPRDiffLineMap()` in webhook-server.ts

3. **`getPRFilesSummaryActivity`**
   - Fetches PR files with statistics (additions, deletions, status)
   - Returns summary with totals and file list
   - Replaces: `getPRFilesSummary()` in webhook-server.ts

4. **`getPRDetailsActivity`**
   - Fetches PR title, body, and URL
   - Returns formatted details for prompts
   - Replaces: `getPRDetailsForPrompt()` in webhook-server.ts

5. **`getIssueDetailsForPromptActivity`**
   - Fetches issue title, body, and URL
   - Returns formatted details for prompts
   - Replaces: `getIssueDetailsForPrompt()` in webhook-server.ts

### Build Activities (`src/temporal/activities/build.activities.ts`)

1. **`runBuildChecksActivity`**
   - Runs build and test commands with timeout handling
   - Supports modes: `check`, `tests-default`, `tests-full`
   - Returns step-by-step results with stdout/stderr
   - Replaces: `runAllowlistedChecks()` in webhook-server.ts

### File Activities (`src/temporal/activities/file.activities.ts`)

1. **`resolveSnapshotWorkspaceForIssueActivity`**
   - Resolves existing session workspace or creates new temp snapshot
   - Returns workspace path, session ID, and cleanup flag
   - Uses git worktree for efficient workspace management
   - Replaces: `resolveSnapshotWorkspaceForIssue()` in webhook-server.ts

## Benefits

### 1. Retry Logic
- Activities can be automatically retried when called from workflows
- Configurable retry policies for transient failures
- Better handling of network timeouts and rate limits

### 2. Timeout Handling
- Built-in timeout management for long-running operations
- Prevents operations from hanging indefinitely
- Better resource management

### 3. Observability
- Activities are visible in Temporal UI when called from workflows
- Better tracking of operation status and duration
- Easier debugging and monitoring

### 4. Consistency
- Same code path whether called directly or from workflows
- Activities are regular async functions, can be called directly
- No breaking changes to existing functionality

### 5. Error Handling
- Better error tracking and logging
- Structured error messages
- Graceful fallback handling

## Usage

### Direct Call (Current Implementation)
Activities can be called directly as regular async functions:

```typescript
import { createPRCheckoutWorktreeActivity } from './temporal/activities/github.activities';

const workspacePath = await createPRCheckoutWorktreeActivity(repo, prNumber);
```

### From Workflow (Future Enhancement)
Activities can be called from workflows for automatic retry/timeout:

```typescript
import { createPRCheckoutWorktreeActivity } from '../activities/github.activities';

export async function myWorkflow(input: WorkflowInput) {
  const workspacePath = await createPRCheckoutWorktreeActivity(input.repo, input.prNumber);
  // ... continue workflow
}
```

## Registration

All activities are registered in `src/temporal/workers/main.worker.ts`:

```typescript
activities: {
  // GitHub activities
  createPRCheckoutWorktreeActivity: githubActivities.createPRCheckoutWorktreeActivity,
  getPRDiffLineMapActivity: githubActivities.getPRDiffLineMapActivity,
  getPRFilesSummaryActivity: githubActivities.getPRFilesSummaryActivity,
  getPRDetailsActivity: githubActivities.getPRDetailsActivity,
  getIssueDetailsForPromptActivity: githubActivities.getIssueDetailsForPromptActivity,
  
  // Build activities
  runBuildChecksActivity: buildActivities.runBuildChecksActivity,
  
  // File activities
  resolveSnapshotWorkspaceForIssueActivity: fileActivities.resolveSnapshotWorkspaceForIssueActivity,
  // ... other activities
}
```

## Migration Status

✅ **Completed:**
- All high-priority functions migrated
- All medium-priority functions migrated
- Activities registered in worker
- Webhook server updated to use activities
- 3 Workflows created:
  - Issue Opened Workflow
  - PR Checkout and Build Workflow
  - PR Review Workflow

## Workflow Registration

The new workflow is registered in `src/temporal/workers/main.worker.ts`:

```typescript
workflowsPath, // Automatically discovers workflows in workflows directory
```

The workflow is exported from `src/temporal/workflows/index.ts` and will be automatically discovered by the worker.

## Workflows Created

### 1. Issue Opened Workflow (`src/temporal/workflows/issue-opened.workflow.ts`)

**Purpose:** Orchestrates the issue opened event handling process

**Steps:**
1. Verify workspace exists
2. Resolve or create snapshot workspace
3. Get issue details
4. Post initial comment to GitHub

**Benefits:**
- Automatic retry on transient failures
- Better error handling and cleanup
- Observable in Temporal UI
- Consistent workflow pattern

**Usage:**
```typescript
import { issueOpenedWorkflow } from './temporal/workflows/issue-opened.workflow';

const result = await temporalClient.workflow.start(issueOpenedWorkflow, {
  taskQueue: 'default',
  workflowId: `issue-${issueNum}-${Date.now()}`,
  args: [{
    repo: 'owner/repo',
    issueNum: 123,
    issue: { title: 'Issue title', body: 'Issue body' },
    workspacePath: '/path/to/workspace',
  }],
});
```

**Note:** Agent spawning with callbacks is still handled in the webhook server due to the complexity of callback handling in workflows. The workflow focuses on workspace preparation and orchestration.

### 2. PR Checkout and Build Workflow (`src/temporal/workflows/pr-checkout-build.workflow.ts`)

**Purpose:** Orchestrates PR checkout and build/test checks

**Steps:**
1. Create PR checkout worktree
2. Run build/test checks
3. Cleanup worktree
4. Return build results

**Benefits:**
- Automatic cleanup on success or failure
- Retry logic for checkout operations
- Timeout handling for long-running builds
- Observable build process

**Usage:**
```typescript
import { prCheckoutBuildWorkflow } from './temporal/workflows/pr-checkout-build.workflow';

const result = await temporalClient.workflow.start(prCheckoutBuildWorkflow, {
  taskQueue: 'default',
  workflowId: `pr-checkout-build-${prNumber}-${Date.now()}`,
  args: [{
    repo: 'owner/repo',
    prNumber: 123,
    mode: 'check', // or 'tests-default', 'tests-full'
    timeoutMs: 10 * 60 * 1000, // 10 minutes
  }],
});
```

### 3. PR Review Workflow (`src/temporal/workflows/pr-review.workflow.ts`)

**Purpose:** Orchestrates PR review process

**Steps:**
1. Create PR checkout worktree
2. Get PR details
3. Prepare workspace for review
4. Post initial comment

**Benefits:**
- Consistent PR review preparation
- Error handling and cleanup
- Observable review process

**Usage:**
```typescript
import { prReviewWorkflow } from './temporal/workflows/pr-review.workflow';

const result = await temporalClient.workflow.start(prReviewWorkflow, {
  taskQueue: 'default',
  workflowId: `pr-review-${prNumber}-${Date.now()}`,
  args: [{
    repo: 'owner/repo',
    prNumber: 123,
    workspacePath: '/path/to/workspace',
  }],
});
```

**Note:** The actual review execution is handled by the webhook server using the `prReviewer` service, as it requires complex diff analysis and inline comment generation.

## Workflow Summary

### Total Workflows: 3

1. **Issue Opened Workflow** - Handles issue opening events
2. **PR Checkout and Build Workflow** - Handles PR checkout and build checks
3. **PR Review Workflow** - Handles PR review preparation

### Workflow Patterns

All workflows follow consistent patterns:
- ✅ Error handling with automatic cleanup
- ✅ Retry logic for transient failures
- ✅ Comprehensive logging
- ✅ Observable in Temporal UI
- ✅ Type-safe inputs and outputs

## Future Enhancements

### Potential Workflows
1. **`handleIssueCommentWorkflow`**
   - Orchestrate issue comment processing
   - Coordinate command parsing, workspace resolution, agent execution
   - Better state management for comment-based interactions
   - Handle commands like `/plan`, `/continue`, `/check`, `/implement`

2. **`handlePRUpdateWorkflow`**
   - Orchestrate PR update operations
   - Coordinate checkout, changes, commit, push
   - Better handling of PR branch updates

3. **`handleSecurityReviewWorkflow`**
   - Orchestrate security review process
   - Coordinate PR checkout, security analysis, review posting
   - Better security review automation

### Additional Activities (Optional)
- `collectRightSideLinesFromPatchActivity` - Extract line numbers from patch
- `formatStatusActivity` - Format command status messages
- `getPRReviewActivity` - Get PR review details

## Testing

To test the activities:

1. **Direct Testing:**
   ```typescript
   import { createPRCheckoutWorktreeActivity } from './temporal/activities/github.activities';
   const result = await createPRCheckoutWorktreeActivity('owner/repo', 123);
   ```

2. **From Workflow:**
   Create a test workflow that calls the activities and verify retry/timeout behavior

3. **Integration Testing:**
   Test webhook server endpoints that use these activities

## Notes

- Activities are regular async functions, so they can be called directly
- When called from workflows, they get automatic retry/timeout benefits
- All activities include comprehensive logging for debugging
- Error handling is consistent across all activities
- Activities use the new git worktree approach for workspace management
