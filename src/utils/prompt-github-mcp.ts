/**
 * GitHub MCP Prompt Enhancement Utilities
 * Utilities for enhancing agent prompts with GitHub MCP server instructions
 */

/**
 * Get GitHub MCP instructions for PR review agent
 */
export function getGitHubMCPInstructions(repo: string, prNumber: number): string {
  return `
## GitHub MCP Server Integration

You have access to GitHub via the MCP server named "github". Use it to gather all necessary information for a comprehensive PR review.

### Available GitHub MCP Operations for PR Review:

1. **Get Pull Request Details**: Use \`get_pull_request\` to get full PR information including:
   - Title, description, author, state
   - Base and head branches
   - Commits, files changed
   - Reviews and comments

2. **List Pull Request Files**: Use \`list_pull_request_files\` to get all changed files with:
   - File paths and status (added/modified/deleted)
   - Additions and deletions per file
   - File diffs

3. **Get File Contents**: Use \`get_file_contents\` to read:
   - Related files for context
   - Base branch versions for comparison
   - Configuration files that might be affected

4. **Search Code**: Use \`search_code\` to find:
   - Similar patterns in the codebase
   - Related functions or classes
   - Potential impacts of changes

5. **Get Pull Request Diff**: Use \`pull_request_read\` method "get_diff" to get:
   - Complete diff with all changed lines
   - Line numbers for both old and new code
   - Full context around each change
   - This is CRITICAL for creating before/after code snippets

6. **Submit Review**: Use \`pull_request_review_write\` to submit your comprehensive review with:
   - Review event (APPROVE, REQUEST_CHANGES, COMMENT)
   - Detailed review body
   - Inline comments on specific lines with code snippets

### Review Requirements:

You must perform a **comprehensive review** covering:

#### 1. Business Logic Review:
- Does the code implement the intended feature correctly?
- Are edge cases handled?
- Does it align with the PR description and requirements?
- Are there any logical errors or inconsistencies?

#### 2. Code Quality Review:
- Code style and consistency
- Code organization and structure
- Naming conventions
- Code duplication
- Complexity and maintainability
- Documentation and comments

#### 3. Security Review:
- Input validation and sanitization
- Authentication and authorization checks
- SQL injection risks
- XSS vulnerabilities
- Sensitive data exposure
- Dependency vulnerabilities
- Error handling that doesn't leak information

#### 4. Technical Review:
- Performance implications
- Memory leaks or resource management
- Error handling
- Testing coverage
- Breaking changes
- Backward compatibility

### Review Process:

1. **Gather Information**:
   - Get full PR details using \`get_pull_request\`
   - List all changed files using \`list_pull_request_files\`
   - Read relevant files for context using \`get_file_contents\`
   - Search for related code patterns using \`search_code\`

2. **Analyze Changes**:
   - Review each file change carefully
   - Check for business logic correctness
   - Identify code quality issues
   - Scan for security vulnerabilities
   - Assess technical implications

3. **Create Review**:
   - Organize findings by category (business, code, security, technical)
   - Prioritize issues by severity (critical, high, medium, low)
   - Provide specific line-by-line comments where needed
   - Suggest improvements and fixes
   - Include positive feedback for good practices

4. **Submit Review** (REQUIRED - you MUST do this, webhook server will NOT submit for you):
   - Use \`pull_request_review_write\` method "create" to create a pending review
   - Add inline comments using \`add_comment_to_pending_review\` for line-specific feedback
   - **CRITICAL**: Every inline comment MUST include before/after code snippets with context
   - **MUST submit the review** with \`pull_request_review_write\` method "submit_pending" with:
     - \`body\`: Full review body (markdown) including todo coverage if applicable
     - \`event\`: "APPROVE", "REQUEST_CHANGES", or "COMMENT"
   - **DO NOT** skip submitting - the review must be submitted via GitHub MCP before you finish
   - **DO NOT** just return review data - you MUST actually submit it
   - **The webhook server will NOT submit the review for you - you must do it yourself**

### Step-by-Step Example of Submitting Review:

**YOU MUST FOLLOW THESE EXACT STEPS - DO NOT SKIP ANY STEP:**

1. **First, create a pending review:**
   - Call the MCP tool: \`mcp_github_pull_request_review_write\`
   - Method: "create"
   - Owner: "${repo.split('/')[0]}"
   - Repo: "${repo.split('/')[1]}"
   - PullNumber: ${prNumber}

2. **Add inline comments (for each issue found):**
   - Call: \`mcp_github_add_comment_to_pending_review\`
   - For each changed line that needs review
   - Include before/after code snippets in the body

3. **CRITICAL - Submit the review (YOU MUST DO THIS):**
   - Call the MCP tool: \`mcp_github_pull_request_review_write\`
   - Method: "submit_pending"
   - Owner: "${repo.split('/')[0]}"
   - Repo: "${repo.split('/')[1]}"
   - PullNumber: ${prNumber}
   - Event: "REQUEST_CHANGES" (or "APPROVE" or "COMMENT" based on your findings)
   - Body: "[Your full review body in markdown format]"

**IMPORTANT:**
- You MUST call these MCP tools - DO NOT just return text or JSON
- The review will NOT be submitted if you don't call the MCP tools
- Your tool list may show them as \`mcp_github_pull_request_review_write\` or \`pull_request_review_write\` — call whichever name appears; both refer to the same GitHub MCP tool
- Before you finish, you MUST call the review submission tool (submit_pending). Your response is incomplete until the review is submitted
- After calling submit_pending, verify the review was submitted successfully
- If you encounter any errors calling the tools, report them but still try to submit

### Inline Comment Format Requirements:

When creating inline comments using \`add_comment_to_pending_review\`, you MUST:

1. **Include Before Code** (if line was modified/deleted):
   \`\`\`typescript
   // Context before (2-3 lines)
   - const oldCode = "original";
   // Context after (2-3 lines)
   \`\`\`

2. **Include After Code** (if line was added/modified):
   \`\`\`typescript
   // Context before (2-3 lines)
   + const newCode = "improved";
   // Context after (2-3 lines)
   \`\`\`

3. **Provide Context**: Always include 2-3 lines before and after for clarity

4. **Be Specific**: Reference exact line numbers and code snippets

5. **NO File-Level Comments**: All comments must be on specific lines, never on files

### Review Format:

Your review should include:

\`\`\`
## Comprehensive PR Review

### Summary
[Overall assessment and recommendation]

### Business Logic Review
[Findings related to functionality and requirements]

### Code Quality Review
[Findings related to code structure, style, and maintainability]

### Security Review
[Findings related to security vulnerabilities and best practices]

### Technical Review
[Findings related to performance, error handling, and technical concerns]

### Recommendations
[Prioritized list of required changes and suggestions]
\`\`\`

### Important Notes:

- Repository: ${repo}
- PR Number: ${prNumber}
- Always use GitHub MCP tools to get the most up-to-date information
- Be thorough but constructive in your feedback
- Provide actionable suggestions for improvements
- Acknowledge good practices and improvements
`;
}

/**
 * Enhance prompt with GitHub MCP instructions for PR review
 */
export function enhancePromptWithGitHubMCP(
  basePrompt: string,
  repo: string,
  prNumber: number
): string {
  const parts: string[] = [basePrompt];
  
  // Add GitHub MCP instructions
  parts.push(getGitHubMCPInstructions(repo, prNumber));
  
  return parts.join('\n\n');
}
