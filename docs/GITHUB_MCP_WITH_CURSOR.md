# Using GitHub MCP with Cursor / استخدام GitHub MCP مع Cursor

## Overview / نظرة عامة

This guide explains how to use GitHub MCP (Model Context Protocol) with Cursor for enhanced code review and GitHub operations. MCP allows Cursor agents to directly interact with GitHub repositories, pull requests, issues, and more.

يشرح هذا الدليل كيفية استخدام GitHub MCP (Model Context Protocol) مع Cursor لمراجعة الكود المحسّنة وعمليات GitHub. يتيح MCP لوكلاء Cursor التفاعل مباشرة مع مستودعات GitHub و Pull Requests والمشاكل والمزيد.

---

## What is MCP? / ما هو MCP؟

**Model Context Protocol (MCP)** is a protocol that allows AI assistants to access external tools and data sources. GitHub MCP provides tools for interacting with GitHub repositories, pull requests, issues, and projects.

**Model Context Protocol (MCP)** هو بروتوكول يسمح للمساعدات الذكية بالوصول إلى أدوات ومصادر بيانات خارجية. يوفر GitHub MCP أدوات للتفاعل مع مستودعات GitHub و Pull Requests والمشاكل والمشاريع.

---

## Prerequisites / المتطلبات

### 1. Cursor with MCP Support

Cursor must have MCP servers configured. The GitHub MCP server should be available in your Cursor settings.

### 2. GitHub Authentication

The GitHub MCP server requires authentication:

```bash
# Verify GitHub CLI is authenticated (used by MCP)
gh auth status

# If not authenticated:
gh auth login
```

### 3. MCP Server Configuration

The GitHub MCP server should be configured in Cursor's settings. Typically, this is done through:
- Cursor Settings → MCP Servers
- Or via configuration file

---

## Available GitHub MCP Tools / أدوات GitHub MCP المتاحة

### Pull Request Operations / عمليات Pull Request

#### 1. Get Pull Request Details
```typescript
// Tool: mcp_github_pull_request_read
// Method: "get"
// Returns: Full PR information including title, description, author, state, branches, commits, files
```

**Usage Example:**
```typescript
// In agent prompt or code
// The agent can call:
mcp_github_pull_request_read({
  method: "get",
  owner: "owner-name",
  repo: "repo-name",
  pullNumber: 123
})
```

#### 2. Get Pull Request Diff
```typescript
// Tool: mcp_github_pull_request_read
// Method: "get_diff"
// Returns: Complete diff with all changed lines, line numbers, and context
```

**Critical for line-by-line reviews:**
- Shows all additions, deletions, and modifications
- Includes line numbers for both old and new code
- Provides full context around each change

#### 3. List Pull Request Files
```typescript
// Tool: mcp_github_pull_request_read
// Method: "get_files"
// Returns: List of all changed files with paths, status, additions, deletions
```

#### 4. Get Pull Request Reviews
```typescript
// Tool: mcp_github_pull_request_read
// Method: "get_reviews"
// Returns: All reviews on the pull request
```

#### 5. Get Pull Request Comments
```typescript
// Tool: mcp_github_pull_request_read
// Method: "get_comments"
// Returns: All comments on the pull request
```

#### 6. Submit Pull Request Review
```typescript
// Tool: mcp_github_pull_request_review_write
// Methods:
//   - "create": Create a pending review
//   - "submit_pending": Submit a pending review
//   - "delete_pending": Delete a pending review
```

**Review Events:**
- `APPROVE`: Approve the PR
- `REQUEST_CHANGES`: Request changes
- `COMMENT`: Add comments only

#### 7. Add Comment to Pending Review
```typescript
// Tool: mcp_github_add_comment_to_pending_review
// Adds inline comments on specific lines
// Must include before/after code snippets
```

### Repository Operations / عمليات المستودع

#### 1. Get File Contents
```typescript
// Tool: mcp_github_get_file_contents
// Read file contents from repository
// Supports different branches/refs
```

#### 2. Search Code
```typescript
// Tool: mcp_github_search_code
// Search for code patterns across repository
// Supports advanced GitHub search syntax
```

#### 3. List Pull Requests
```typescript
// Tool: mcp_github_list_pull_requests
// List PRs with filtering options
```

#### 4. Get Commit Details
```typescript
// Tool: mcp_github_get_commit
// Get commit information including diff
```

### Issue Operations / عمليات المشاكل

#### 1. Get Issue Details
```typescript
// Tool: mcp_github_issue_read
// Method: "get"
// Returns: Issue details
```

#### 2. Create/Update Issues
```typescript
// Tool: mcp_github_issue_write
// Methods: "create", "update"
```

#### 3. Add Issue Comments
```typescript
// Tool: mcp_github_add_issue_comment
// Add comments to issues
```

---

## How It Works in This Codebase / كيف يعمل في هذا المشروع

### Architecture / البنية المعمارية

```
GitHub Webhook → Webhook Server → Enhanced PR Reviewer → Cursor Agent → GitHub MCP → GitHub API
```

### Key Components / المكونات الرئيسية

#### 1. GitHub MCP Instructions Utility
**File:** `src/utils/prompt-github-mcp.ts`

Provides instructions for agents on how to use GitHub MCP tools:

```typescript
import { getGitHubMCPInstructions, enhancePromptWithGitHubMCP } from '../utils/prompt-github-mcp';

// Get instructions for PR review
const instructions = getGitHubMCPInstructions('owner/repo', prNumber);

// Enhance a prompt with GitHub MCP instructions
const enhancedPrompt = enhancePromptWithGitHubMCP(basePrompt, 'owner/repo', prNumber);
```

#### 2. Enhanced PR Reviewer Service
**File:** `src/services/pr-reviewer-enhanced.ts`

Uses Cursor agent with GitHub MCP to perform comprehensive reviews:

```typescript
import { EnhancedPRReviewerService } from './pr-reviewer-enhanced';

const reviewer = new EnhancedPRReviewerService();
const result = await reviewer.reviewPullRequestWithAgent(
  'owner/repo',
  prNumber,
  workspacePath
);
```

#### 3. Cursor Agent Service
**File:** `src/services/cursor-agent.service.ts`

Spawns Cursor agents with enhanced prompts that include GitHub MCP instructions:

```typescript
import { cursorAgentService } from './cursor-agent.service';

const response = await cursorAgentService.spawnAgentAndCollectResponse(
  enhancedPrompt, // Contains GitHub MCP instructions
  workspacePath,
  { timeout: 15 * 60 * 1000 } // 15 minutes for comprehensive review
);
```

---

## Usage Examples / أمثلة الاستخدام

### Example 1: PR Review with GitHub MCP / مثال 1: مراجعة PR باستخدام GitHub MCP

#### Step 1: Trigger Review
In a GitHub PR comment:
```
@numrh-saas /review
```

#### Step 2: Agent Process
1. **Agent receives prompt** with GitHub MCP instructions
2. **Agent uses GitHub MCP tools** to:
   - Get PR details: `mcp_github_pull_request_read(method: "get")`
   - Get PR diff: `mcp_github_pull_request_read(method: "get_diff")`
   - List files: `mcp_github_pull_request_read(method: "get_files")`
   - Read related files: `mcp_github_get_file_contents`
   - Search code: `mcp_github_search_code`

3. **Agent analyzes** the changes:
   - Business logic review
   - Code quality review
   - Security review
   - Technical review

4. **Agent submits review** using GitHub MCP:
   ```typescript
   // Create pending review
   mcp_github_pull_request_review_write({
     method: "create",
     owner: "owner",
     repo: "repo",
     pullNumber: 123
   })
   
   // Add inline comments
   mcp_github_add_comment_to_pending_review({
     owner: "owner",
     repo: "repo",
     pullNumber: 123,
     path: "src/file.ts",
     line: 42,
     body: "Issue description with before/after code",
     side: "RIGHT"
   })
   
   // Submit review
   mcp_github_pull_request_review_write({
     method: "submit_pending",
     owner: "owner",
     repo: "repo",
     pullNumber: 123,
     event: "REQUEST_CHANGES",
     body: "Full review body in markdown"
   })
   ```

#### Step 3: Review Appears on GitHub
The review is automatically submitted to GitHub and appears on the PR.

### Example 2: Custom Agent with GitHub MCP / مثال 2: وكيل مخصص مع GitHub MCP

```typescript
import { enhancePromptWithGitHubMCP } from '../utils/prompt-github-mcp';
import { cursorAgentService } from './cursor-agent.service';

// Create custom prompt
const basePrompt = `
Analyze this pull request and provide feedback on:
1. Code quality
2. Potential bugs
3. Security concerns
4. Performance implications
`;

// Enhance with GitHub MCP instructions
const enhancedPrompt = enhancePromptWithGitHubMCP(
  basePrompt,
  'owner/repo',
  prNumber
);

// Run agent
const response = await cursorAgentService.spawnAgentAndCollectResponse(
  enhancedPrompt,
  workspacePath,
  { timeout: 10 * 60 * 1000 } // 10 minutes
);
```

---

## Review Process Flow / سير عملية المراجعة

### Complete Review Workflow / سير عمل المراجعة الكامل

```
1. Webhook receives /review command
   ↓
2. Enhanced PR Reviewer Service called
   ↓
3. Prompt created with GitHub MCP instructions
   ↓
4. Cursor Agent spawned with enhanced prompt
   ↓
5. Agent uses GitHub MCP tools:
   - Get PR details
   - Get PR diff
   - List changed files
   - Read related files
   - Search code
   ↓
6. Agent analyzes changes:
   - Business logic
   - Code quality
   - Security
   - Technical aspects
   ↓
7. Agent creates review:
   - Creates pending review
   - Adds inline comments
   - Submits review
   ↓
8. Review appears on GitHub PR
```

---

## GitHub MCP Instructions Format / تنسيق تعليمات GitHub MCP

The instructions provided to agents include:

### 1. Available Operations
Lists all available GitHub MCP tools and their purposes.

### 2. Review Requirements
Defines what the agent must review:
- Business logic
- Code quality
- Security
- Technical aspects

### 3. Review Process
Step-by-step process:
1. Gather information using MCP tools
2. Analyze changes
3. Create review
4. **Submit review** (REQUIRED)

### 4. Submission Requirements
**CRITICAL:** The agent MUST submit the review using GitHub MCP:
- Create pending review
- Add inline comments
- Submit with appropriate event

**The webhook server will NOT submit the review - the agent must do it.**

---

## Inline Comment Format / تنسيق التعليقات المضمنة

When creating inline comments, agents must include:

### Before Code (if modified/deleted)
```typescript
// Context before (2-3 lines)
- const oldCode = "original";
// Context after (2-3 lines)
```

### After Code (if added/modified)
```typescript
// Context before (2-3 lines)
+ const newCode = "improved";
// Context after (2-3 lines)
```

### Complete Comment Format
```markdown
**Issue Type**: [Business Logic|Code Quality|Security|Technical]

**Severity**: [critical|high|medium|low]

**Before:**
\`\`\`typescript
// Context lines before
- const oldCode = "problematic code";
// Context lines after
\`\`\`

**After (Suggested):**
\`\`\`typescript
// Context lines before
+ const newCode = "improved code";
// Context lines after
\`\`\`

**Description**: [Detailed explanation]

**Suggestion**: [How to fix it]
```

---

## Configuration / الإعدادات

### Timeout Settings
Enhanced reviews use longer timeouts to allow comprehensive analysis:

```typescript
timeout: 15 * 60 * 1000 // 15 minutes
```

### Review Events
- **APPROVE**: No critical issues found
- **REQUEST_CHANGES**: Issues require fixes
- **COMMENT**: Informational review only

### MCP Server Detection
The system automatically detects if GitHub MCP instructions are present in prompts:

```typescript
const hasGitHubMCP = prompt.includes('GitHub MCP Server') || 
                     prompt.includes('pull_request_review_write') ||
                     prompt.includes('MUST Submit review using GitHub MCP');
```

If GitHub MCP is detected, the system preserves those instructions and optionally adds other MCP integrations (like TODO MCP).

---

## Troubleshooting / استكشاف الأخطاء

### Issue: Agent Not Using GitHub MCP

**Symptoms:**
- Agent doesn't call MCP tools
- Review not submitted to GitHub

**Solutions:**
1. **Verify MCP instructions in prompt:**
   ```typescript
   const instructions = getGitHubMCPInstructions(repo, prNumber);
   console.log('MCP instructions length:', instructions.length);
   ```

2. **Check agent has MCP access:**
   - Verify Cursor MCP server configuration
   - Check GitHub authentication: `gh auth status`

3. **Verify prompt enhancement:**
   ```typescript
   const enhanced = enhancePromptWithGitHubMCP(basePrompt, repo, prNumber);
   console.log('Enhanced prompt includes MCP:', enhanced.includes('GitHub MCP'));
   ```

### Issue: Review Not Submitted

**Symptoms:**
- Agent analyzes but doesn't submit review
- Review data returned but not on GitHub

**Solutions:**
1. **Check submission instructions:**
   - Instructions must explicitly state: "MUST submit review"
   - Must include step-by-step submission process

2. **Verify MCP tool calls:**
   - Agent must call `pull_request_review_write` with method "submit_pending"
   - Must include event and body parameters

3. **Check for errors:**
   - Review agent logs for MCP tool call errors
   - Verify GitHub authentication

### Issue: MCP Tools Not Available

**Symptoms:**
- Error: "MCP tool not found"
- Agent cannot access GitHub

**Solutions:**
1. **Verify MCP server configuration:**
   - Check Cursor settings for MCP servers
   - Verify GitHub MCP server is enabled

2. **Check authentication:**
   ```bash
   gh auth status
   gh auth refresh
   ```

3. **Verify repository access:**
   ```bash
   gh repo view owner/repo
   ```

---

## Best Practices / أفضل الممارسات

### 1. Always Include Submission Instructions
When creating prompts for PR review, always include explicit instructions to submit the review:

```typescript
// ✅ Good
const prompt = `
Review this PR and SUBMIT the review using GitHub MCP.
You MUST call pull_request_review_write with method "submit_pending".
`;

// ❌ Bad
const prompt = `
Review this PR.
// Missing submission instructions
`;
```

### 2. Provide Context in Comments
Always include before/after code snippets in inline comments:

```typescript
// ✅ Good
body: `
**Before:**
\`\`\`typescript
- const old = "code";
\`\`\`

**After:**
\`\`\`typescript
+ const new = "code";
\`\`\`
`

// ❌ Bad
body: "This code has an issue"
// Missing code context
```

### 3. Use Appropriate Review Events
Choose the right event based on findings:

- **APPROVE**: Code is good, no changes needed
- **REQUEST_CHANGES**: Critical issues found, changes required
- **COMMENT**: Informational feedback, no blocking issues

### 4. Set Appropriate Timeouts
Allow enough time for comprehensive reviews:

```typescript
// For comprehensive reviews
timeout: 15 * 60 * 1000 // 15 minutes

// For quick reviews
timeout: 5 * 60 * 1000 // 5 minutes
```

---

## Related Documentation / وثائق ذات صلة

- [Enhanced PR Review with GitHub MCP](./ENHANCED_PR_REVIEW_WITH_GITHUB_MCP.md) - Detailed PR review documentation
- [GitHub CLI Usage](./GITHUB_CLI_USAGE.md) - GitHub CLI commands
- [Webhook Server](./WEBHOOK_ANALYSIS.md) - Webhook implementation details

---

## Summary / الملخص

**Key Points:**

1. **GitHub MCP** provides tools for Cursor agents to interact with GitHub
2. **Agents can** read PRs, files, search code, and submit reviews
3. **Must explicitly instruct** agents to submit reviews via MCP
4. **Inline comments** should include before/after code snippets
5. **Comprehensive reviews** cover business logic, code quality, security, and technical aspects

**Workflow:**
1. Enhance prompt with GitHub MCP instructions
2. Agent uses MCP tools to gather information
3. Agent analyzes and creates review
4. Agent submits review via GitHub MCP
5. Review appears on GitHub PR

---

*Last updated: Based on codebase analysis and implementation*
