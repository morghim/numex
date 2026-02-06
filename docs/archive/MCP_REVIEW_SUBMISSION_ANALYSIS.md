# MCP Review Submission Analysis

## Summary

Ran `npm run cli agent check-mcp` to diagnose why agents are not submitting pull request reviews using MCP tools.

## Findings

### 1. MCP Tools Are Available ✅

The check-mcp command reports that all required MCP tools are available:
- ✅ `mcp_github_pull_request_read`
- ✅ `mcp_github_pull_request_review_write`
- ✅ `mcp_github_add_comment_to_pending_review`

**However**, the verification is optimistic - it only checks:
1. GitHub CLI is installed (`gh --version`)
2. GitHub CLI is authenticated (`gh auth status`)
3. Agent command can spawn successfully

It does NOT actually verify that the agent can successfully call the MCP tools.

### 2. Bug in Tool Detection Logic 🐛

**File**: `src/services/cursor-agent.service.ts`  
**Function**: `isReviewSubmissionTool` (lines 371-395)

**Issues**:
1. **Unreachable code**: The function returns early at line 377, but has dead code after that (lines 378-394)
2. **Variable name error**: Lines 385 and 390 reference `name` instead of `toolName`, which would cause a ReferenceError if that code were reachable
3. **Logic issue**: The function correctly detects the tool, but the unreachable code suggests incomplete implementation

```typescript
const isReviewSubmissionTool = (toolName: string): boolean => {
  if (!toolName) return false;
  return isExpectedTool(toolName, 'pull_request_review_write') ||
         toolName.toLowerCase().includes('review_write') ||
         toolName.toLowerCase().includes('submit_review');
  
  // ❌ UNREACHABLE CODE BELOW - This never executes!
  const falsePositives = [...];
  if (falsePositives.some(fp => name.includes(fp) || name === fp)) { // ❌ 'name' should be 'toolName'
    return false;
  }
  // ... more unreachable code
};
```

### 3. Agent Tool Call Detection

The agent service attempts to detect MCP tool calls by:
1. Parsing JSON stream output from the agent command
2. Looking for tool call events in the stream
3. Extracting tool names from various possible structures
4. Checking if tool names match expected patterns

**Detection methods**:
- Direct tool name extraction from `tool_call.name`, `tool_call.tool_name`, etc.
- JSON string matching for `'pull_request_review'` or `'review_write'`
- Pattern matching against known tool name variations

### 4. Why Reviews Might Not Be Submitted

Possible reasons the agent isn't submitting reviews:

1. **Agent doesn't call the tool**: The agent might not understand the instructions or might be returning review data as text instead of calling MCP tools

2. **Tool call not detected**: The agent might be calling the tool, but the detection logic isn't catching it due to:
   - Tool name format mismatch
   - Tool call structure not matching expected format
   - Tool call happening in a way that's not captured in the stream

3. **Tool call fails silently**: The agent might be calling the tool, but it's failing and the error isn't being logged properly

4. **Incomplete tool call**: The agent might be creating a pending review but not submitting it (missing the `submit_pending` step)

## Recommendations

### Immediate Fixes

1. **Fix the `isReviewSubmissionTool` function**:
   - Remove unreachable code
   - Fix variable name reference (`name` → `toolName`)
   - Add proper false positive filtering if needed

2. **Improve tool call detection**:
   - Add more logging to see what tool calls are actually being detected
   - Log the raw tool call structure when detection fails
   - Add detection for tool call errors/failures

3. **Enhance verification**:
   - Actually test calling an MCP tool (not just checking CLI availability)
   - Verify the agent can see and call the tools
   - Add timeout detection for tool calls

### Long-term Improvements

1. **Better error handling**:
   - Capture and log MCP tool call errors
   - Provide feedback to agent when tool calls fail
   - Add retry logic for failed tool calls

2. **Enhanced logging**:
   - Log all tool calls (successful and failed)
   - Log tool call parameters (sanitized)
   - Log tool call responses

3. **Verification improvements**:
   - Actually verify review was submitted by checking GitHub API
   - Compare detected tool calls with actual GitHub review submissions
   - Add metrics for tool call success rate

## Next Steps

1. Fix the `isReviewSubmissionTool` function bug
2. Add enhanced logging to see what tool calls are actually happening
3. Test with a real PR review to see if tool calls are detected
4. Check agent logs for any MCP tool call errors
5. Verify the agent is receiving the correct instructions about submitting reviews

## Command to Run

To check MCP tool availability:
```bash
npm run cli -- agent check-mcp --workspace /path/to/workspace
```

To see detailed tool call detection during a review:
- Check the webhook server logs when a PR review is triggered
- Look for lines starting with `🔧 [MCP Tool Call]` or `⚠️ Agent did NOT call pull_request_review_write`
