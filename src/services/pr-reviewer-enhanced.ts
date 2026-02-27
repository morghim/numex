/**
 * Enhanced PR Reviewer Service using Agent with GitHub MCP
 * Performs comprehensive reviews using AI agent with GitHub MCP access
 */

import { cursorAgentService } from './cursor-agent.service.js';
import { logger } from '../utils/logger.js';
import { enhancePromptWithGitHubMCP } from '../utils/prompt-github-mcp.js';
import { PRReviewResult, PRReviewComment, BugReport } from './pr-reviewer.js';
import { parseReviewOutput } from '../contracts/review.contract.js';
import { modelRoutingService } from './model-routing.service.js';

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
   * Perform comprehensive PR review using agent with GitHub MCP.
   * Optional preReviewFindings (from ESLint/Semgrep) are injected into the prompt.
   */
  async reviewPullRequestWithAgent(
    repo: string,
    prNumber: number,
    workspacePath: string,
    preReviewFindings?: Array<{ tool: string; path: string; line: number; message: string; severity: string }>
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
      const reviewPrompt = this.createReviewPrompt(repo, prNumber, todoCoverage, preReviewFindings);
      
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
          model: modelRoutingService.route('review').model,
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
   * Create review prompt for agent.
   * Structured as: Role > Context > Steps > Output Format > Constraints
   * to maximize model comprehension and reduce redundancy.
   */
  private createReviewPrompt(
    repo: string,
    prNumber: number,
    todoCoverage?: any,
    preReviewFindings?: Array<{ tool: string; path: string; line: number; message: string; severity: string }>
  ): string {
    const [owner, repoName] = repo.split('/');

    const sections: string[] = [];

    // === ROLE (concise) ===
    sections.push(
      `You are an expert code reviewer performing a comprehensive line-by-line review of PR #${prNumber} in ${repo}.`
    );

    // === STEPS (ordered) ===
    sections.push(`## Steps

1. **Gather information** via GitHub MCP:
   - \`pull_request_read\` method "get" — full PR details
   - \`pull_request_read\` method "get_diff" — all changed lines with context
   - \`get_file_contents\` — related files for understanding

2. **Analyze every changed line** across four categories:
   - **Business Logic** — correctness, edge cases, requirements alignment
   - **Code Quality** — readability, duplication, naming, complexity
   - **Security** — injection, auth, data exposure, error leaks
   - **Technical** — performance, error handling, testing, breaking changes

3. **Submit review via GitHub MCP** (3 sub-steps):
   a. Create pending review: \`pull_request_review_write\` method "create" (owner: "${owner}", repo: "${repoName}", pullNumber: ${prNumber})
   b. Add inline comments: \`add_comment_to_pending_review\` for each issue (path, line, body with before/after code, side: "RIGHT")
   c. Submit review: \`pull_request_review_write\` method "submit_pending" with body and event ("APPROVE" | "REQUEST_CHANGES" | "COMMENT")

   You MUST complete step 3c — the webhook server will NOT submit for you.`);

    // === INLINE COMMENT FORMAT ===
    sections.push(`## Inline Comment Format

Each comment body must include:

\`\`\`
**[Issue Type]** — **Severity**: critical|high|medium|low

**Before:**
\\\`\\\`\\\`typescript
// 2-3 context lines
- problematic code
// 2-3 context lines
\\\`\\\`\\\`

**After (Suggested):**
\\\`\\\`\\\`typescript
// 2-3 context lines
+ improved code
// 2-3 context lines
\\\`\\\`\\\`

**Why**: Explanation of the issue
**Fix**: Actionable suggestion
\`\`\``);

    // === OUTPUT FORMAT ===
    sections.push(`## Response Format (JSON)

\`\`\`json
{
  "summary": "Overall assessment",
  "recommendation": "APPROVE|REQUEST_CHANGES|COMMENT",
  "businessLogic": [{ "file": "", "line": 0, "description": "", "severity": "" }],
  "codeQuality": [{ "file": "", "line": 0, "description": "", "severity": "" }],
  "security": [{ "file": "", "line": 0, "description": "", "severity": "" }],
  "technical": [{ "file": "", "line": 0, "description": "", "severity": "" }],
  "reviewBody": "Full markdown review body",
  "inlineComments": [{ "path": "", "line": 0, "side": "RIGHT", "body": "" }]
}
\`\`\``);

    // === PRE-REVIEW FINDINGS (conditional) ===
    if (preReviewFindings && preReviewFindings.length > 0) {
      const lines = [
        `## Pre-review findings (${preReviewFindings.length} from static tools)`,
        'Consider these when reviewing; you may cite or expand on them:',
        '',
        ...preReviewFindings.slice(0, 50).map((f) => `- **${f.tool}** \`${f.path}:${f.line}\` [${f.severity}] ${f.message}`),
      ];
      if (preReviewFindings.length > 50) {
        lines.push(`\n... and ${preReviewFindings.length - 50} more.`);
      }
      sections.push(lines.join('\n'));
    }

    // === TODO COVERAGE (conditional) ===
    if (todoCoverage && todoCoverage.totalTodos > 0) {
      const todoLines: string[] = [
        `## Associated Todos`,
        `**Coverage:** ${todoCoverage.coveredTodos}/${todoCoverage.totalTodos}`,
      ];

      if (todoCoverage.coveredTodosList.length > 0) {
        todoLines.push('', '### Covered:');
        todoCoverage.coveredTodosList.forEach((todo: { priority: string; title: string }) => {
          todoLines.push(`- **[${todo.priority.toUpperCase()}]** ${todo.title}`);
        });
      }

      if (todoCoverage.missingTodos.length > 0) {
        todoLines.push('', '### Missing (verify if implemented):');
        todoCoverage.missingTodos.forEach((todo: { priority: string; title: string; reason?: string; suggestedFiles?: string[]; description?: string }) => {
          todoLines.push(`- **[${todo.priority.toUpperCase()}]** ${todo.title} — ${todo.reason || 'not found in diff'}`);
          if (todo.suggestedFiles?.length) {
            todoLines.push(`  Files to check: ${todo.suggestedFiles.join(', ')}`);
          }
        });
      }

      sections.push(todoLines.join('\n'));
    }

    // === CONSTRAINTS (deduplicated, concise) ===
    sections.push(`## Constraints

- All comments on specific lines (never file-level)
- Include before/after code snippets in every inline comment
- Be constructive — acknowledge good practices
- Include todo coverage in review body if todos are associated
- You MUST call the MCP submit tool before finishing — do not just return JSON

Begin your review now.`);

    return sections.join('\n\n');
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
    const contractResult = parseReviewOutput(response);
    if (contractResult) {
      logger.info('✅ PR review output contract validated');
      const toIssue = (issue: { file?: string; line?: number; description?: string; severity?: string }) => ({
        file: issue.file ?? '',
        line: issue.line ?? 0,
        description: issue.description ?? '',
        severity: issue.severity ?? 'medium',
      });
      const businessLogicIssues = contractResult.businessLogic.map(toIssue);
      const codeQualityIssues = contractResult.codeQuality.map(toIssue);
      const securityIssues = contractResult.security.map(toIssue);
      const technicalIssues = contractResult.technical.map(toIssue);

      const allBugs: BugReport[] = [
        ...businessLogicIssues.map((issue) => ({
          file: issue.file,
          line: issue.line,
          description: `[Business Logic] ${issue.description}`,
          severity: issue.severity as 'low' | 'medium' | 'high' | 'critical',
        })),
        ...codeQualityIssues.map((issue) => ({
          file: issue.file,
          line: issue.line,
          description: `[Code Quality] ${issue.description}`,
          severity: issue.severity as 'low' | 'medium' | 'high' | 'critical',
        })),
        ...securityIssues.map((issue) => ({
          file: issue.file,
          line: issue.line,
          description: `[Security] ${issue.description}`,
          severity: issue.severity as 'low' | 'medium' | 'high' | 'critical',
        })),
        ...technicalIssues.map((issue) => ({
          file: issue.file,
          line: issue.line,
          description: `[Technical] ${issue.description}`,
          severity: issue.severity as 'low' | 'medium' | 'high' | 'critical',
        })),
      ];

      const comments: PRReviewComment[] = allBugs.map((bug) => ({
        path: bug.file,
        line: bug.line,
        body: bug.description,
        severity: bug.severity === 'critical' || bug.severity === 'high'
          ? 'error'
          : bug.severity === 'medium'
            ? 'warning'
            : 'info',
      }));

      const approved = contractResult.recommendation === 'APPROVE';

      const toRequired = (arr: Array<{ file?: string; line?: number; description?: string; severity?: string }>) =>
        arr.map((issue) => ({
          file: issue.file ?? '',
          line: issue.line ?? 0,
          description: issue.description ?? '',
          severity: issue.severity ?? 'medium',
        }));
      return {
        approved,
        comments,
        suggestions: [],
        bugsFound: allBugs,
        summary: contractResult.summary,
        businessLogicIssues: toRequired(businessLogicIssues),
        codeQualityIssues: toRequired(codeQualityIssues),
        securityIssues: toRequired(securityIssues),
        technicalIssues: toRequired(technicalIssues),
        reviewBody: contractResult.reviewBody,
        inlineComments: contractResult.inlineComments.map((c) => ({
          path: c.path,
          line: c.line,
          body: c.body,
          side: c.side,
          beforeCode: c.beforeCode,
          afterCode: c.afterCode,
          contextBefore: c.contextBefore,
          contextAfter: c.contextAfter,
        })),
        todoCoverage: todoCoverage || undefined,
      };
    }

    logger.warn('⚠️ PR review output failed schema validation; using resilient fallback parser');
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
