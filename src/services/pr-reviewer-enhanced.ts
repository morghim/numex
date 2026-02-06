/**
 * Enhanced PR Reviewer Service using Agent with GitHub MCP
 * Performs comprehensive reviews using AI agent with GitHub MCP access
 */

import { cursorAgentService } from './cursor-agent.service.js';
import { logger } from '../utils/logger.js';
import { enhancePromptWithGitHubMCP } from '../utils/prompt-github-mcp.js';
import { PRReviewResult, PRReviewComment, BugReport } from './pr-reviewer.js';

export interface EnhancedPRReviewResult extends PRReviewResult {
  businessLogicIssues: Array<{ file: string; line: number; description: string; severity: string }>;
  codeQualityIssues: Array<{ file: string; line: number; description: string; severity: string }>;
  securityIssues: Array<{ file: string; line: number; description: string; severity: string }>;
  technicalIssues: Array<{ file: string; line: number; description: string; severity: string }>;
  reviewBody: string;
  inlineComments: Array<{ path: string; line: number; body: string; side: 'RIGHT' | 'LEFT'; beforeCode?: string; afterCode?: string; contextBefore?: string[]; contextAfter?: string[] }>;
  todoCoverage?: {
    totalTodos: number;
    coveredTodos: number;
    missingTodos: Array<{
      id: string;
      title: string;
      description: string | null;
      priority: string;
      reason: string;
      suggestedFiles?: string[];
    }>;
    coveredTodosList: Array<{
      id: string;
      title: string;
      priority: string;
    }>;
  };
}

export class EnhancedPRReviewerService {
  /**
   * Perform comprehensive PR review using agent with GitHub MCP
   */
  async reviewPullRequestWithAgent(
    repo: string,
    prNumber: number,
    workspacePath: string
  ): Promise<EnhancedPRReviewResult> {
    try {
      logger.info(`🔍 Starting comprehensive review of PR #${prNumber} using agent with GitHub MCP...`);

      // Pre-flight check: Verify MCP tools are available
      logger.info(`🔍 Checking MCP tool availability...`);
      try {
        const { verifyGitHubMCPTools } = await import('./mcp-verification.service.js');
        const mcpCheck = await verifyGitHubMCPTools(workspacePath);
        
        if (!mcpCheck.available) {
          const errorMsg = `Cannot perform review: Required MCP tools not available. ` +
            `Missing: ${mcpCheck.missingTools.join(', ')}. ` +
            (mcpCheck.error ? `Error: ${mcpCheck.error}` : '');
          
          logger.error(`❌ ${errorMsg}`);
          throw new Error(errorMsg);
        }
        
        logger.info(`✅ All required MCP tools are available`);
        logger.info(`   Available tools: ${mcpCheck.availableTools.join(', ')}`);
      } catch (mcpError: any) {
        // If verification fails, log warning but continue (fallback will handle it)
        logger.warn(`⚠️  MCP tool verification failed: ${mcpError.message}`);
        logger.warn(`⚠️  Continuing with review, but agent may not be able to submit via MCP`);
        logger.warn(`⚠️  Fallback mechanism will be used if agent cannot submit`);
      }

      // Check todo coverage
      let todoCoverage;
      try {
        const { todoCoverageService } = await import('./todo-coverage.service.js');
        todoCoverage = await todoCoverageService.checkTodoCoverage(repo, prNumber, workspacePath);
        logger.info(`📋 Todo coverage: ${todoCoverage.coveredTodos}/${todoCoverage.totalTodos} todos covered`);
      } catch (e: any) {
        logger.warn(`⚠️ Could not check todo coverage: ${e.message}`);
        // Continue without todo coverage
      }

      // Create comprehensive review prompt
      const reviewPrompt = this.createReviewPrompt(repo, prNumber, todoCoverage);
      
      // Enhance prompt with GitHub MCP instructions
      const enhancedPrompt = enhancePromptWithGitHubMCP(reviewPrompt, repo, prNumber);

      // Use review token if available, otherwise fall back to main token
      const { config } = await import('../config/index.js');
      const reviewToken = config.githubReviewToken;
      const customEnv: Record<string, string> = {};
      
      // Set GITHUB_TOKEN for the agent process to use review token
      if (reviewToken) {
        customEnv.GITHUB_TOKEN = reviewToken;
        customEnv.GH_TOKEN = reviewToken; // Also set GH_TOKEN for GitHub CLI
        logger.info(`🔐 Using separate review token for PR review (token length: ${reviewToken.length})`);
      } else {
        logger.info(`ℹ️  No review token configured, using main token`);
      }

      // Use agent to perform review (with longer timeout for comprehensive review)
      const reviewResponse = await cursorAgentService.spawnAgentAndCollectResponse(
        enhancedPrompt,
        workspacePath,
        {
          timeout: 15 * 60 * 1000, // 15 minutes for comprehensive review
          customEnv, // Pass custom environment with review token
        }
      );

      // Parse agent response to extract review details
      const reviewResponseText = typeof reviewResponse === 'string' ? reviewResponse : reviewResponse.text || JSON.stringify(reviewResponse);
      const reviewResult = this.parseReviewResponse(reviewResponseText, repo, prNumber, todoCoverage);

      logger.info(`✅ Review completed. Found ${reviewResult.bugsFound.length} bugs, ${reviewResult.securityIssues.length} security issues`);

      return reviewResult;
    } catch (e: any) {
      logger.error('❌ Error in enhanced PR review:', e);
      throw e;
    }
  }

  /**
   * Create review prompt for agent
   */
  private createReviewPrompt(
    repo: string,
    prNumber: number,
    todoCoverage?: any
  ): string {
    let prompt = `You are an expert code reviewer. Your task is to perform a comprehensive LINE-BY-LINE review of Pull Request #${prNumber} in repository ${repo}.

## Critical Requirements:

1. **MUST review ALL changed lines** - Every line that was added, modified, or deleted must be reviewed
2. **NO file-level reviews** - All comments MUST be on specific lines, never on files
3. **Include code snippets** - Every inline comment MUST include:
   - **Before code** (if line was modified/deleted)
   - **After code** (if line was added/modified)
   - **Context** (2-3 lines before and after for clarity)

## Your Task:

1. Use GitHub MCP tools to gather ALL information:
   - Get full PR details using \`pull_request_read\` method "get"
   - Get PR diff using \`pull_request_read\` method "get_diff" to see ALL line-by-line changes
   - For each changed file, get the full diff with context
   - Read related files for understanding context

2. For EACH changed line, analyze:
   - **Business Logic**: Does it correctly implement the intended feature?
   - **Code Quality**: Is it well-written, readable, maintainable?
   - **Security**: Any vulnerabilities or risks?
   - **Technical**: Performance, error handling, best practices?

3. Create inline comments with this EXACT format:

\`\`\`markdown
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

**Description**: [Detailed explanation of the issue]

**Suggestion**: [How to fix it]
\`\`\`

4. **MUST Submit review using GitHub MCP** (REQUIRED - webhook server will NOT submit for you):
   - Call the tool \`pull_request_review_write\` or \`mcp_github_pull_request_review_write\` (use whichever name appears in your tool list) method "create" to create a pending review
   - For EACH changed line that needs review, use \`add_comment_to_pending_review\` or \`mcp_github_add_comment_to_pending_review\`:
     - \`path\`: File path
     - \`line\`: Line number in NEW code (RIGHT side)
     - \`body\`: Formatted comment with before/after code snippets (MUST include before/after code)
     - \`side\`: "RIGHT" for new code, "LEFT" for old code (if commenting on deletion)
   - **CRITICAL**: You MUST submit the review with \`pull_request_review_write\` or \`mcp_github_pull_request_review_write\` method "submit_pending" with:
     - \`body\`: The full review body (markdown formatted) including todo coverage section
     - \`event\`: "APPROVE", "REQUEST_CHANGES", or "COMMENT" based on your recommendation
   - **DO NOT** just return the review data - you MUST actually call the MCP tool to submit before finishing
   - **The webhook server will NOT submit the review for you - you must do it yourself**
   - If your tool list shows different names (e.g. \`pullRequestReviewWriteToolCall\`), call that tool to create and submit the review

## Review Format (JSON for your response):

\`\`\`json
{
  "summary": "Overall assessment covering all changes",
  "recommendation": "APPROVE|REQUEST_CHANGES|COMMENT",
  "totalLinesReviewed": 150,
  "totalIssuesFound": 12,
  "businessLogic": [...],
  "codeQuality": [...],
  "security": [...],
  "technical": [...],
  "reviewBody": "Full markdown review body",
  "inlineComments": [
    {
      "path": "src/file.ts",
      "line": 42,
      "side": "RIGHT",
      "body": "Formatted comment with before/after code snippets"
    }
  ]
}
\`\`\`

## Important Rules:

- ✅ Review EVERY changed line
- ✅ Include before/after code in EVERY comment
- ✅ Use specific line numbers (never file-level)
- ✅ Provide actionable suggestions
- ✅ Be constructive and helpful
- ✅ **MUST submit the review via GitHub MCP** - this is REQUIRED, not optional
- ✅ Include todo coverage analysis in review body if todos are associated
- ❌ NEVER create file-level comments
- ❌ NEVER skip reviewing changed lines
- ❌ NEVER submit review without inline comments for all issues
- ❌ NEVER just return review data without submitting - you MUST call GitHub MCP to submit`;

    // Add todo coverage section if available
    if (todoCoverage && todoCoverage.totalTodos > 0) {
      prompt += `\n\n## Associated Todos:\n\n`;
      prompt += `**Total Todos:** ${todoCoverage.totalTodos}\n`;
      prompt += `**Covered:** ${todoCoverage.coveredTodos}\n`;
      prompt += `**Missing:** ${todoCoverage.missingTodos.length}\n\n`;
      
      if (todoCoverage.coveredTodosList.length > 0) {
        prompt += `### ✅ Covered Todos:\n\n`;
        todoCoverage.coveredTodosList.forEach((todo: { priority: string; title: string }) => {
          prompt += `- **[${todo.priority.toUpperCase()}]** ${todo.title}\n`;
        });
        prompt += `\n`;
      }
      
      if (todoCoverage.missingTodos.length > 0) {
        prompt += `### ❌ Missing Todos (Not Covered in PR):\n\n`;
        todoCoverage.missingTodos.forEach((todo: { priority: string; title: string; reason?: string; suggestedFiles?: string[]; description?: string }) => {
          prompt += `- **[${todo.priority.toUpperCase()}]** ${todo.title}\n`;
          prompt += `  - **Reason:** ${todo.reason}\n`;
          if (todo.suggestedFiles && todo.suggestedFiles.length > 0) {
            prompt += `  - **Files to check:** ${todo.suggestedFiles.join(', ')}\n`;
          }
          if (todo.description) {
            prompt += `  - **Description:** ${todo.description.substring(0, 200)}\n`;
          }
        });
        prompt += `\n**Please verify if these todos are actually implemented in the PR. If they are, please note this in your review.**\n\n`;
      }
    }

    prompt += `\nBegin your comprehensive line-by-line review now.`;
    return prompt;
  }

  /**
   * Parse agent response to extract review details
   */
  private parseReviewResponse(
    response: string,
    repo: string,
    prNumber: number,
    todoCoverage?: any
  ): EnhancedPRReviewResult {
    // Try to extract JSON from response (multiple strategies for robustness)
    let reviewData: any = {};

    function tryParseJson(candidate: string): any | null {
      try {
        const trimmed = candidate.trim();
        if (!trimmed) return null;
        return JSON.parse(trimmed);
      } catch {
        return null;
      }
    }

    try {
      // 1) Fenced code block (```json ... ``` or ``` ... ```)
      const jsonMatch = response.match(/```json\s*([\s\S]*?)\s*```/) ||
        response.match(/```\s*([\s\S]*?)\s*```/);
      if (jsonMatch) {
        reviewData = tryParseJson(jsonMatch[1]);
      }
      // 2) Single JSON object in response (e.g. "Here is the review: { ... }")
      if (!reviewData || typeof reviewData !== 'object') {
        const firstBrace = response.indexOf('{');
        if (firstBrace !== -1) {
          let depth = 0;
          let end = -1;
          for (let i = firstBrace; i < response.length; i++) {
            if (response[i] === '{') depth++;
            else if (response[i] === '}') {
              depth--;
              if (depth === 0) {
                end = i;
                break;
              }
            }
          }
          if (end !== -1) {
            reviewData = tryParseJson(response.slice(firstBrace, end + 1));
          }
        }
      }
      // 3) Entire response as JSON
      if (!reviewData || typeof reviewData !== 'object') {
        reviewData = tryParseJson(response);
      }

      if (!reviewData || typeof reviewData !== 'object') {
        throw new Error('No valid JSON found');
      }
    } catch {
      // Fallback: use agent text as review body (e.g. natural language or when review was submitted via MCP)
      logger.info('ℹ️  Using agent response as review (no JSON block found; MCP or natural-language response is fine)');
      logger.info(`ℹ️  Agent response length: ${response.length} chars`);
      reviewData = {
        summary: response.substring(0, 500),
        reviewBody: response,
        recommendation: 'REQUEST_CHANGES',
      };
    }

    // Convert to structured format
    const businessLogicIssues = (reviewData.businessLogic || []).map((issue: any) => ({
      file: issue.file || '',
      line: issue.line || 0,
      description: issue.description || '',
      severity: issue.severity || 'medium',
    }));

    const codeQualityIssues = (reviewData.codeQuality || []).map((issue: any) => ({
      file: issue.file || '',
      line: issue.line || 0,
      description: issue.description || '',
      severity: issue.severity || 'medium',
    }));

    const securityIssues = (reviewData.security || []).map((issue: any) => ({
      file: issue.file || '',
      line: issue.line || 0,
      description: issue.description || '',
      severity: issue.severity || 'high',
    }));

    const technicalIssues = (reviewData.technical || []).map((issue: any) => ({
      file: issue.file || '',
      line: issue.line || 0,
      description: issue.description || '',
      severity: issue.severity || 'medium',
    }));

    // Combine all issues into bugsFound
    const allBugs: BugReport[] = [
      ...businessLogicIssues.map((issue: any) => ({
        file: issue.file,
        line: issue.line,
        description: `[Business Logic] ${issue.description}`,
        severity: issue.severity as 'low' | 'medium' | 'high' | 'critical',
      })),
      ...codeQualityIssues.map((issue: any) => ({
        file: issue.file,
        line: issue.line,
        description: `[Code Quality] ${issue.description}`,
        severity: issue.severity as 'low' | 'medium' | 'high' | 'critical',
      })),
      ...securityIssues.map((issue: any) => ({
        file: issue.file,
        line: issue.line,
        description: `[Security] ${issue.description}`,
        severity: issue.severity as 'low' | 'medium' | 'high' | 'critical',
      })),
      ...technicalIssues.map((issue: any) => ({
        file: issue.file,
        line: issue.line,
        description: `[Technical] ${issue.description}`,
        severity: issue.severity as 'low' | 'medium' | 'high' | 'critical',
      })),
    ];

    // Convert to comments
    const comments: PRReviewComment[] = allBugs.map((bug) => ({
      path: bug.file,
      line: bug.line,
      body: bug.description,
      severity: bug.severity === 'critical' || bug.severity === 'high' ? 'error' : 
                bug.severity === 'medium' ? 'warning' : 'info',
    }));

    // Determine approval
    const hasCriticalIssues = allBugs.some(b => b.severity === 'critical' || b.severity === 'high');
    const approved = !hasCriticalIssues && securityIssues.length === 0;

    return {
      approved,
      comments,
      suggestions: [],
      bugsFound: allBugs,
      summary: reviewData.summary || reviewData.reviewBody || 'Review completed',
      businessLogicIssues,
      codeQualityIssues,
      securityIssues,
      technicalIssues,
      reviewBody: reviewData.reviewBody || reviewData.summary || '',
      inlineComments: (reviewData.inlineComments || []).map((c: any) => ({
        path: c.path,
        line: c.line,
        body: c.body,
        side: c.side || 'RIGHT',
        beforeCode: c.beforeCode,
        afterCode: c.afterCode,
        contextBefore: c.contextBefore,
        contextAfter: c.contextAfter,
      })),
      todoCoverage: todoCoverage || undefined,
    };
  }
}

export const enhancedPRReviewer = new EnhancedPRReviewerService();
