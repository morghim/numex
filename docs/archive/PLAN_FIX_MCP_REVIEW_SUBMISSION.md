# Plan to Fix MCP Review Submission Issue
# خطة إصلاح مشكلة إرسال مراجعة MCP

## Overview / نظرة عامة

**Goal:** Ensure agents can consistently submit PR reviews via GitHub MCP instead of falling back to manual submission.

**الهدف:** ضمان أن الوكلاء يمكنهم إرسال مراجعات PR بشكل متسق عبر GitHub MCP بدلاً من العودة إلى الإرسال اليدوي.

---

## Phase 1: Diagnostic & Verification Tools / المرحلة 1: أدوات التشخيص والتحقق

### Task 1.1: Add MCP Tool Availability Check Function
**File:** `src/services/mcp-verification.service.ts` (NEW)

**Implementation:**
```typescript
/**
 * Verify MCP tools are available for agent
 */
export async function verifyMCPToolsAvailable(
  requiredTools: string[],
  workspacePath: string
): Promise<{
  available: boolean;
  missingTools: string[];
  availableTools: string[];
  error?: string;
}> {
  // Check if agent process can access MCP tools
  // This will be done by spawning a test agent command
  // and checking if tools are accessible
}
```

**Acceptance Criteria:**
- ✅ Function returns list of available vs missing tools
- ✅ Handles errors gracefully
- ✅ Works in both CLI and workflow contexts

---

### Task 1.2: Add Agent CLI Command for MCP Verification
**File:** `src/cli/commands/agent.commands.ts`

**New Command:**
```typescript
agentCmd
  .command('check-mcp')
  .description('Check MCP tool availability for agents')
  .option('--workspace <path>', 'Workspace path')
  .option('--server <name>', 'MCP server name (e.g., github)', 'github')
  .action(async (options) => {
    // 1. List available MCP tools
    // 2. Check GitHub MCP server connection
    // 3. Verify required tools exist
    // 4. Display diagnostic information
  });
```

**Output Format:**
```
MCP Tool Availability Check
===========================

Server: github
Status: ✅ Connected

Required Tools:
  ✅ mcp_github_pull_request_read
  ✅ mcp_github_pull_request_review_write
  ✅ mcp_github_add_comment_to_pending_review
  ⚠️  mcp_github_get_pull_request_diff (not found)

Available Tools (5):
  - mcp_github_pull_request_read
  - mcp_github_list_pull_request_files
  - mcp_github_pull_request_review_write
  - mcp_github_add_comment_to_pending_review
  - mcp_github_get_file_contents

Recommendation: All required tools are available ✅
```

**Acceptance Criteria:**
- ✅ Command lists all available MCP tools
- ✅ Identifies missing required tools
- ✅ Provides actionable recommendations
- ✅ Works without spawning full agent

---

### Task 1.3: Add Pre-flight MCP Check in Enhanced PR Reviewer
**File:** `src/services/pr-reviewer-enhanced.ts`

**Implementation:**
```typescript
async reviewPullRequestWithAgent(...) {
  // Pre-flight check: Verify MCP tools are available
  console.log(`🔍 Checking MCP tool availability...`);
  const mcpCheck = await verifyMCPToolsAvailable(
    [
      'mcp_github_pull_request_read',
      'mcp_github_pull_request_review_write',
      'mcp_github_add_comment_to_pending_review'
    ],
    workspacePath
  );
  
  if (!mcpCheck.available) {
    console.error(`❌ Required MCP tools not available:`);
    mcpCheck.missingTools.forEach(tool => {
      console.error(`   - ${tool}`);
    });
    throw new Error(
      `Cannot perform review: Required MCP tools not available. ` +
      `Missing: ${mcpCheck.missingTools.join(', ')}`
    );
  }
  
  console.log(`✅ All required MCP tools are available`);
  // Continue with agent review...
}
```

**Acceptance Criteria:**
- ✅ Fails fast if MCP tools not available
- ✅ Provides clear error message with missing tools
- ✅ Logs diagnostic information

---

## Phase 2: Improve Tool Name Detection / المرحلة 2: تحسين اكتشاف أسماء الأدوات

### Task 2.1: Enhance Tool Name Extraction
**File:** `src/services/cursor-agent.service.ts`

**Current Issue:** Tool names might not match between prompt instructions and actual available tools.

**Fix:**
```typescript
// Add function to normalize tool names
function normalizeMCPToolName(name: string): string {
  // Handle various formats:
  // - mcp_github_pull_request_review_write
  // - pull_request_review_write
  // - mcp_githubPullRequestReviewWrite
  // - PullRequestReviewWriteToolCall
  
  // Convert to standard format: mcp_github_pull_request_review_write
}

// Update extractToolName to use normalization
const extractToolName = (parsed: any): string | null => {
  const rawName = /* existing extraction logic */;
  if (rawName) {
    return normalizeMCPToolName(rawName);
  }
  return null;
};
```

**Acceptance Criteria:**
- ✅ Handles all known tool name formats
- ✅ Normalizes to consistent format
- ✅ Works with Cursor's camelCase format

---

### Task 2.2: Add Tool Name Mapping
**File:** `src/services/cursor-agent.service.ts`

**Implementation:**
```typescript
// Map prompt tool names to actual MCP tool names
const TOOL_NAME_MAP: Record<string, string[]> = {
  'pull_request_review_write': [
    'mcp_github_pull_request_review_write',
    'mcp_githubPullRequestReviewWrite',
    'pullRequestReviewWriteToolCall'
  ],
  'add_comment_to_pending_review': [
    'mcp_github_add_comment_to_pending_review',
    'mcp_githubAddCommentToPendingReview',
    'addCommentToPendingReviewToolCall'
  ],
  // ... more mappings
};

// Check if detected tool matches any expected tool name
function isExpectedTool(detectedName: string, expectedName: string): boolean {
  const normalized = normalizeMCPToolName(detectedName);
  const expectedVariants = TOOL_NAME_MAP[expectedName] || [expectedName];
  return expectedVariants.some(variant => 
    normalizeMCPToolName(variant) === normalized
  );
}
```

**Acceptance Criteria:**
- ✅ Maps all known tool name variations
- ✅ Handles case-insensitive matching
- ✅ Extensible for new tools

---

## Phase 3: Enhanced Error Handling & Diagnostics / المرحلة 3: معالجة الأخطاء المحسّنة والتشخيص

### Task 3.1: Improve Error Messages in Webhook Server
**File:** `src/webhook-server.ts`

**Current:** Generic "Agent did not submit review via MCP"

**Enhanced:**
```typescript
if (!reviewSubmitted) {
  console.warn(`⚠️  Agent did not submit review via MCP`);
  console.warn(`   Diagnostic Information:`);
  console.warn(`   - MCP tools detected: ${Array.from(mcpToolCallsSet).join(', ') || 'none'}`);
  console.warn(`   - PR review tool called: ${prReviewToolCalled ? 'yes' : 'no'}`);
  console.warn(`   - Total tool calls: ${toolCallsDetected}`);
  
  if (toolCallsDetected === 0) {
    console.warn(`   ⚠️  No MCP tool calls detected at all`);
    console.warn(`   Possible causes:`);
    console.warn(`   1. MCP server not available to agent`);
    console.warn(`   2. Agent tool-calling disabled`);
    console.warn(`   3. Agent running in restricted environment`);
  } else if (!prReviewToolCalled) {
    console.warn(`   ⚠️  Agent called MCP tools but not the review submission tool`);
    console.warn(`   Tools called: ${Array.from(mcpToolCallsSet).join(', ')}`);
    console.warn(`   Expected: pull_request_review_write or similar`);
  }
  
  // Continue with fallback...
}
```

**Acceptance Criteria:**
- ✅ Provides specific diagnostic information
- ✅ Helps identify root cause
- ✅ Actionable recommendations

---

### Task 3.2: Add MCP Tool Call Logging
**File:** `src/services/cursor-agent.service.ts`

**Enhancement:**
```typescript
// Add detailed logging for MCP tool calls
if (toolName && isValidMCPToolName(toolName)) {
  toolCallsDetected++;
  mcpToolCallsSet.add(toolName);
  
  // Enhanced logging
  console.log(`🔧 [MCP Tool Call #${toolCallsDetected}] ${toolName}`);
  
  // Log tool arguments (sanitized)
  if (parsed.tool_call) {
    const toolKey = Object.keys(parsed.tool_call)[0];
    const toolArgs = parsed.tool_call[toolKey]?.args;
    if (toolArgs) {
      console.log(`   Args: ${JSON.stringify(sanitizeArgs(toolArgs), null, 2)}`);
    }
  }
  
  // Check if it's the review submission tool
  if (isExpectedTool(toolName, 'pull_request_review_write')) {
    prReviewToolCalled = true;
    console.log(`✅ Agent is calling PR review submission tool!`);
  }
}
```

**Acceptance Criteria:**
- ✅ Logs all MCP tool calls with details
- ✅ Sanitizes sensitive arguments
- ✅ Identifies review submission tool calls

---

## Phase 4: Prompt Improvements / المرحلة 4: تحسينات المطالبة

### Task 4.1: Add Tool Name Verification to Prompt
**File:** `src/utils/prompt-github-mcp.ts`

**Enhancement:**
```typescript
export function getGitHubMCPInstructions(repo: string, prNumber: number): string {
  return `
## GitHub MCP Server Integration

**IMPORTANT:** Before starting, verify you have access to GitHub MCP tools.
If you cannot access these tools, report this immediately.

### Step 0: Verify Tool Access (REQUIRED)
1. First, try to list available MCP tools or resources
2. Verify you can see GitHub MCP tools
3. If tools are not available, STOP and report the issue

### Available GitHub MCP Operations for PR Review:

[... existing instructions ...]

### Tool Names to Use:
When calling tools, use these exact names (or their variants):
- \`mcp_github_pull_request_read\` (or \`pull_request_read\`)
- \`mcp_github_pull_request_review_write\` (or \`pull_request_review_write\`)
- \`mcp_github_add_comment_to_pending_review\` (or \`add_comment_to_pending_review\`)

If a tool name doesn't work, try variations:
- With/without \`mcp_\` prefix
- With/without \`github\` prefix
- camelCase vs snake_case

[... rest of instructions ...]
`;
}
```

**Acceptance Criteria:**
- ✅ Instructs agent to verify tool access first
- ✅ Lists exact tool names to use
- ✅ Provides fallback tool name variations

---

### Task 4.2: Add Tool Call Verification Step
**File:** `src/utils/prompt-github-mcp.ts`

**Enhancement:**
```typescript
### Step-by-Step Example of Submitting Review:

**YOU MUST FOLLOW THESE EXACT STEPS - DO NOT SKIP ANY STEP:**

0. **VERIFY TOOL ACCESS (NEW - REQUIRED):**
   - Try calling: \`mcp_github_pull_request_read\` or list MCP resources
   - If this fails, STOP and report: "MCP tools not available"
   - Only proceed if you can successfully call GitHub MCP tools

1. **First, create a pending review:**
   [... existing steps ...]

[... rest of steps ...]
```

**Acceptance Criteria:**
- ✅ Adds verification step before review
- ✅ Clear instructions to stop if tools unavailable
- ✅ Prevents wasted agent time

---

## Phase 5: Configuration & Environment / المرحلة 5: التكوين والبيئة

### Task 5.1: Add MCP Configuration Check
**File:** `src/config/index.ts` or new `src/config/mcp.config.ts`

**Implementation:**
```typescript
export interface MCPConfig {
  github: {
    enabled: boolean;
    serverName: string;
    requiredTools: string[];
  };
}

export function getMCPConfig(): MCPConfig {
  return {
    github: {
      enabled: process.env.MCP_GITHUB_ENABLED !== 'false',
      serverName: process.env.MCP_GITHUB_SERVER_NAME || 'github',
      requiredTools: [
        'mcp_github_pull_request_read',
        'mcp_github_pull_request_review_write',
        'mcp_github_add_comment_to_pending_review'
      ]
    }
  };
}

export function validateMCPConfig(): {
  valid: boolean;
  errors: string[];
} {
  const config = getMCPConfig();
  const errors: string[] = [];
  
  if (config.github.enabled) {
    // Check if GitHub CLI is available (used by MCP)
    try {
      execSync('gh --version', { stdio: 'ignore' });
    } catch {
      errors.push('GitHub CLI (gh) not found. Required for GitHub MCP.');
    }
    
    // Check if authenticated
    try {
      execSync('gh auth status', { stdio: 'ignore' });
    } catch {
      errors.push('GitHub CLI not authenticated. Run: gh auth login');
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}
```

**Acceptance Criteria:**
- ✅ Validates MCP configuration at startup
- ✅ Checks GitHub CLI availability
- ✅ Verifies authentication
- ✅ Provides clear error messages

---

### Task 5.2: Add Environment Variable Documentation
**File:** `docs/MCP_CONFIGURATION.md` (NEW)

**Content:**
```markdown
# MCP Configuration Guide

## Environment Variables

- `MCP_GITHUB_ENABLED`: Enable/disable GitHub MCP (default: true)
- `MCP_GITHUB_SERVER_NAME`: MCP server name for GitHub (default: 'github')

## Prerequisites

1. GitHub CLI installed and authenticated
2. Cursor with MCP support enabled
3. GitHub MCP server configured in Cursor

## Verification

Run: `npm run cli -- agent check-mcp`
```

**Acceptance Criteria:**
- ✅ Documents all MCP-related environment variables
- ✅ Provides setup instructions
- ✅ Includes troubleshooting guide

---

## Phase 6: Testing & Validation / المرحلة 6: الاختبار والتحقق

### Task 6.1: Add Unit Tests for MCP Verification
**File:** `src/services/__tests__/mcp-verification.test.ts` (NEW)

**Tests:**
- ✅ Verify MCP tools available
- ✅ Detect missing tools
- ✅ Handle errors gracefully
- ✅ Normalize tool names correctly

---

### Task 6.2: Add Integration Test for Review Submission
**File:** `tests/integration/pr-review-mcp.test.ts` (NEW)

**Test Scenario:**
1. Mock MCP tool availability
2. Trigger PR review
3. Verify agent calls MCP tools
4. Verify review is submitted via MCP (not fallback)

**Acceptance Criteria:**
- ✅ Test passes when MCP tools available
- ✅ Test fails gracefully when tools unavailable
- ✅ Verifies tool calls are made correctly

---

### Task 6.3: Manual Testing Checklist
**File:** `docs/TESTING_MCP_REVIEW.md` (NEW)

**Checklist:**
- [ ] Run `agent check-mcp` - should show all tools available
- [ ] Trigger PR review on test PR
- [ ] Verify agent calls MCP tools (check logs)
- [ ] Verify review submitted via MCP (not fallback)
- [ ] Test with MCP disabled - should fail fast with clear error
- [ ] Test with missing tools - should identify missing tools

---

## Implementation Order / ترتيب التنفيذ

### Week 1: Foundation
1. ✅ Task 1.1: MCP verification service
2. ✅ Task 1.2: Agent CLI command
3. ✅ Task 1.3: Pre-flight check

### Week 2: Detection & Error Handling
4. ✅ Task 2.1: Tool name normalization
5. ✅ Task 2.2: Tool name mapping
6. ✅ Task 3.1: Enhanced error messages
7. ✅ Task 3.2: MCP tool call logging

### Week 3: Configuration & Testing
8. ✅ Task 4.1: Prompt improvements
9. ✅ Task 4.2: Tool verification in prompt
10. ✅ Task 5.1: MCP configuration check
11. ✅ Task 5.2: Documentation

### Week 4: Testing & Validation
12. ✅ Task 6.1: Unit tests
13. ✅ Task 6.2: Integration tests
14. ✅ Task 6.3: Manual testing

---

## Success Criteria / معايير النجاح

### Primary Goals
- ✅ **90%+ of reviews submitted via MCP** (not fallback)
- ✅ **Clear diagnostics** when MCP tools unavailable
- ✅ **Fast failure** when tools not available (no wasted agent time)

### Secondary Goals
- ✅ **Comprehensive logging** of MCP tool calls
- ✅ **Easy troubleshooting** via CLI commands
- ✅ **Well-documented** configuration and setup

---

## Risk Mitigation / تخفيف المخاطر

### Risk 1: MCP Tools Not Available in Workflow Context
**Mitigation:**
- Pre-flight check fails fast
- Clear error message with troubleshooting steps
- Fallback mechanism still works

### Risk 2: Tool Name Mismatches
**Mitigation:**
- Tool name normalization
- Tool name mapping
- Multiple name format support

### Risk 3: Performance Impact
**Mitigation:**
- Pre-flight check is lightweight
- Caching of tool availability
- Async verification

---

## Monitoring & Metrics / المراقبة والمقاييس

### Metrics to Track
1. **MCP Submission Rate**: % of reviews submitted via MCP vs fallback
2. **Tool Availability**: % of reviews where MCP tools were available
3. **Tool Call Success**: % of MCP tool calls that succeeded
4. **Error Types**: Distribution of error types (missing tools, auth, etc.)

### Logging
- Log all MCP tool availability checks
- Log all MCP tool calls (with sanitized args)
- Log review submission method (MCP vs fallback)
- Log errors with full context

---

## Rollout Plan / خطة النشر

### Phase 1: Internal Testing (Week 1-2)
- Deploy to development environment
- Test with real PRs
- Monitor metrics

### Phase 2: Beta Testing (Week 3)
- Deploy to staging
- Test with select PRs
- Gather feedback

### Phase 3: Production (Week 4)
- Deploy to production
- Monitor closely for first week
- Collect metrics and adjust

---

## Related Files / الملفات ذات الصلة

### New Files
- `src/services/mcp-verification.service.ts`
- `src/config/mcp.config.ts`
- `docs/MCP_CONFIGURATION.md`
- `docs/TESTING_MCP_REVIEW.md`
- `src/services/__tests__/mcp-verification.test.ts`
- `tests/integration/pr-review-mcp.test.ts`

### Modified Files
- `src/cli/commands/agent.commands.ts`
- `src/services/pr-reviewer-enhanced.ts`
- `src/services/cursor-agent.service.ts`
- `src/webhook-server.ts`
- `src/utils/prompt-github-mcp.ts`
- `src/config/index.ts`

---

## Notes / ملاحظات

1. **Backward Compatibility**: Fallback mechanism must remain functional
2. **Error Handling**: All new code must handle errors gracefully
3. **Logging**: Comprehensive logging for debugging
4. **Documentation**: Keep documentation updated with changes

---

## Next Steps / الخطوات التالية

1. Review and approve this plan
2. Create GitHub issues for each task
3. Assign tasks to developers
4. Begin implementation with Phase 1
5. Track progress and adjust as needed
