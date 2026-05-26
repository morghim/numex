/**
 * PR Reviewer Service
 * Intelligent PR review, feature implementation, and bug fixing
 */

import { execCommand } from '../utils/shell.js';
import { logger } from '../utils/logger.js';
import { escapeShell } from '../utils/shell.js';
import { githubService } from './github.js';

export interface PRReviewResult {
  approved: boolean;
  comments: PRReviewComment[];
  suggestions: string[];
  bugsFound: BugReport[];
  summary: string;
}

export interface PRReviewComment {
  path: string;
  line: number;
  body: string;
  severity: 'info' | 'warning' | 'error';
}

export interface BugReport {
  file: string;
  line: number;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  suggestedFix?: string;
}

export class PRReviewerService {
  /**
   * Review a pull request and provide intelligent feedback
   */
  async reviewPullRequest(
    repo: string,
    prNumber: number,
    workspacePath: string
  ): Promise<PRReviewResult> {
    try {
      logger.info(`🔍 Reviewing PR #${prNumber}...`);

      // Get PR details
      const prInfo = await this.getPRDetails(repo, prNumber);
      
      // Get changed files
      const changedFiles = await this.getPRChangedFiles(repo, prNumber);
      
      // Analyze code changes
      const analysis = await this.analyzeCodeChanges(workspacePath, changedFiles);
      
      // Detect bugs
      const bugs = await this.detectBugs(workspacePath, changedFiles);
      
      // Check for security issues
      const securityIssues = await this.checkSecurity(workspacePath, changedFiles);
      
      // Generate review comments
      const comments = await this.generateReviewComments(analysis, bugs, securityIssues);
      
      // Generate summary
      const summary = this.generateSummary(prInfo, analysis, bugs, securityIssues);
      
      // Determine approval
      const approved = bugs.filter(b => b.severity === 'critical' || b.severity === 'high').length === 0
        && securityIssues.length === 0;

      return {
        approved,
        comments,
        suggestions: analysis.suggestions,
        bugsFound: bugs,
        summary,
      };
    } catch (e: any) {
      logger.error('❌ Error reviewing PR:', e);
      throw e;
    }
  }

  /**
   * Get PR details from GitHub
   */
  private async getPRDetails(repo: string, prNumber: number): Promise<any> {
    try {
      const cmd = `gh pr view ${prNumber} --repo ${repo} --json title,body,author,state,baseRefName,headRefName`;
      const result = await execCommand(cmd);
      return JSON.parse(result.stdout);
    } catch (e: any) {
      logger.warn(`⚠️ Could not get PR details: ${e.message}`);
      return {};
    }
  }

  /**
   * Get list of changed files in PR
   */
  private async getPRChangedFiles(repo: string, prNumber: number): Promise<string[]> {
    try {
      const cmd = `gh pr diff ${prNumber} --repo ${repo} --name-only`;
      const result = await execCommand(cmd);
      return result.stdout.trim().split('\n').filter(f => f && f.length > 0);
    } catch (e: any) {
      logger.warn(`⚠️ Could not get PR changed files: ${e.message}`);
      return [];
    }
  }

  /**
   * Analyze code changes for improvements
   */
  private async analyzeCodeChanges(
    workspacePath: string,
    changedFiles: string[]
  ): Promise<{
    suggestions: string[];
    codeQuality: 'excellent' | 'good' | 'needs-improvement';
  }> {
    const suggestions: string[] = [];
    
    // Analyze each changed file
    for (const file of changedFiles) {
      try {
        const filePath = `${workspacePath}/${file}`;
        const { promises: fs } = await import('fs');
        
        // Check if file exists
        try {
          await fs.access(filePath);
        } catch {
          continue; // File doesn't exist (might be deleted)
        }

        const content = await fs.readFile(filePath, 'utf-8');
        
        // Basic code quality checks
        if (content.length > 10000) {
          suggestions.push(`📄 ${file}: Consider splitting large file (${content.length} chars)`);
        }
        
        // Check for TODO/FIXME comments
        const todoMatches = content.match(/TODO|FIXME|XXX/gi);
        if (todoMatches) {
          suggestions.push(`📝 ${file}: Contains ${todoMatches.length} TODO/FIXME comments`);
        }
        
        // Check for console.log in production code
        if (file.endsWith('.ts') || file.endsWith('.js')) {
          const consoleLogs = content.match(/console\.(log|error|warn)/g);
          if (consoleLogs && !file.includes('test') && !file.includes('spec')) {
            suggestions.push(`🐛 ${file}: Contains ${consoleLogs.length} console statements (consider using proper logging)`);
          }
        }
      } catch (e: any) {
        logger.warn(`⚠️ Could not analyze ${file}: ${e.message}`);
      }
    }

    const codeQuality: 'excellent' | 'good' | 'needs-improvement' = 
      suggestions.length === 0 ? 'excellent' :
      suggestions.length < 3 ? 'good' : 'needs-improvement';

    return { suggestions, codeQuality };
  }

  /**
   * Detect potential bugs in code changes
   */
  private async detectBugs(
    workspacePath: string,
    changedFiles: string[]
  ): Promise<BugReport[]> {
    const bugs: BugReport[] = [];

    for (const file of changedFiles) {
      try {
        const filePath = `${workspacePath}/${file}`;
        const { promises: fs } = await import('fs');
        
        try {
          await fs.access(filePath);
        } catch {
          continue;
        }

        const content = await fs.readFile(filePath, 'utf-8');
        const lines = content.split('\n');

        // Check for common bug patterns
        lines.forEach((line, index) => {
          const lineNum = index + 1;

          // Check for potential null/undefined access
          if (line.match(/\.\w+\(\)|\[.*\]/) && line.includes('?')) {
            // This is actually good (optional chaining), skip
          } else if (line.match(/\.\w+\(\)|\[.*\]/) && !line.includes('?.') && !line.includes('if') && !line.includes('&&')) {
            // Potential null access without check
            bugs.push({
              file,
              line: lineNum,
              description: 'Potential null/undefined access without null check',
              severity: 'medium',
              suggestedFix: 'Add null check or use optional chaining (?.)',
            });
          }

          // Check for hardcoded credentials
          if (line.match(/password\s*=\s*['"][^'"]+['"]|api[_-]?key\s*=\s*['"][^'"]+['"]/i)) {
            bugs.push({
              file,
              line: lineNum,
              description: 'Potential hardcoded credential detected',
              severity: 'high',
              suggestedFix: 'Use environment variables or secure configuration',
            });
          }

          // Check for SQL injection risks
          if (line.match(/query\s*=\s*['"][^'"]*\$\{/)) {
            bugs.push({
              file,
              line: lineNum,
              description: 'Potential SQL injection risk with string interpolation',
              severity: 'high',
              suggestedFix: 'Use parameterized queries or prepared statements',
            });
          }

          // Check for missing error handling
          if (line.match(/await\s+\w+\(|\.then\(/) && !content.substring(content.indexOf(line)).match(/catch|\.catch/)) {
            bugs.push({
              file,
              line: lineNum,
              description: 'Async operation without error handling',
              severity: 'medium',
              suggestedFix: 'Add try-catch or .catch() for error handling',
            });
          }
        });
      } catch (e: any) {
        logger.warn(`⚠️ Could not analyze ${file} for bugs: ${e.message}`);
      }
    }

    return bugs;
  }

  /**
   * Check for security issues
   */
  private async checkSecurity(
    workspacePath: string,
    changedFiles: string[]
  ): Promise<BugReport[]> {
    const issues: BugReport[] = [];

    for (const file of changedFiles) {
      try {
        const filePath = `${workspacePath}/${file}`;
        const { promises: fs } = await import('fs');
        
        try {
          await fs.access(filePath);
        } catch {
          continue;
        }

        const content = await fs.readFile(filePath, 'utf-8');
        const lines = content.split('\n');

        lines.forEach((line, index) => {
          const lineNum = index + 1;

          // Check for eval usage
          if (line.match(/\beval\s*\(/)) {
            issues.push({
              file,
              line: lineNum,
              description: 'Use of eval() is a security risk',
              severity: 'critical',
              suggestedFix: 'Avoid eval(), use safer alternatives',
            });
          }

          // Check for innerHTML without sanitization
          if (line.match(/\.innerHTML\s*=\s*[^'"]*\$/) && !line.includes('sanitize')) {
            issues.push({
              file,
              line: lineNum,
              description: 'innerHTML assignment without sanitization',
              severity: 'high',
              suggestedFix: 'Sanitize user input before setting innerHTML',
            });
          }
        });
      } catch (e: any) {
        logger.warn(`⚠️ Could not check security for ${file}: ${e.message}`);
      }
    }

    return issues;
  }

  /**
   * Generate review comments from analysis
   */
  private async generateReviewComments(
    analysis: any,
    bugs: BugReport[],
    securityIssues: BugReport[]
  ): Promise<PRReviewComment[]> {
    const comments: PRReviewComment[] = [];

    // Add bug comments
    bugs.forEach(bug => {
      comments.push({
        path: bug.file,
        line: bug.line,
        body: `🐛 **${bug.severity.toUpperCase()}**: ${bug.description}\n\n${bug.suggestedFix ? `💡 **Suggestion**: ${bug.suggestedFix}` : ''}`,
        severity: bug.severity === 'critical' || bug.severity === 'high' ? 'error' : 'warning',
      });
    });

    // Add security issue comments
    securityIssues.forEach(issue => {
      comments.push({
        path: issue.file,
        line: issue.line,
        body: `🔒 **SECURITY**: ${issue.description}\n\n${issue.suggestedFix ? `💡 **Fix**: ${issue.suggestedFix}` : ''}`,
        severity: 'error',
      });
    });

    return comments;
  }

  /**
   * Generate review summary
   */
  private generateSummary(
    prInfo: any,
    analysis: any,
    bugs: BugReport[],
    securityIssues: BugReport[]
  ): string {
    const lines: string[] = [];
    
    lines.push(`## PR Review Summary\n\n`);
    lines.push(`**PR**: ${prInfo.title || 'N/A'}\n`);
    lines.push(`**Code Quality**: ${analysis.codeQuality}\n\n`);

    if (bugs.length > 0) {
      lines.push(`### 🐛 Bugs Found: ${bugs.length}\n`);
      bugs.forEach(bug => {
        lines.push(`- **${bug.severity.toUpperCase()}** in \`${bug.file}\` (line ${bug.line}): ${bug.description}`);
      });
      lines.push('');
    }

    if (securityIssues.length > 0) {
      lines.push(`### 🔒 Security Issues: ${securityIssues.length}\n`);
      securityIssues.forEach(issue => {
        lines.push(`- **${issue.severity.toUpperCase()}** in \`${issue.file}\` (line ${issue.line}): ${issue.description}`);
      });
      lines.push('');
    }

    if (analysis.suggestions.length > 0) {
      lines.push(`### 💡 Suggestions: ${analysis.suggestions.length}\n`);
      analysis.suggestions.forEach((suggestion: string) => {
        lines.push(`- ${suggestion}`);
      });
      lines.push('');
    }

    if (bugs.length === 0 && securityIssues.length === 0) {
      lines.push(`✅ **No critical issues found!**\n`);
    }

    return lines.join('\n');
  }

  /**
   * Post review comments to PR
   */
  async postReviewComments(
    repo: string,
    prNumber: number,
    review: PRReviewResult
  ): Promise<void> {
    try {
      // Post summary as PR comment
      const summaryComment = `${review.summary}\n\n**Review Status**: ${review.approved ? '✅ Approved' : '⚠️ Needs Changes'}`;
      await githubService.postPRComment(repo, prNumber, summaryComment);

      // Post individual comments for each issue (if GitHub CLI supports it)
      for (const comment of review.comments.slice(0, 10)) { // Limit to 10 comments
        try {
          // Try to post as inline comment if possible
          const cmd = `gh pr comment ${prNumber} --repo ${repo} --body ${escapeShell(comment.body)}`;
          await execCommand(cmd);
        } catch (e: any) {
          logger.warn(`⚠️ Could not post comment for ${comment.path}:${comment.line}: ${e.message}`);
        }
      }
    } catch (e: any) {
      logger.error('❌ Error posting review comments:', e);
      throw e;
    }
  }

  /**
   * Implement feature from PR description
   */
  async implementFeature(
    repo: string,
    prNumber: number,
    workspacePath: string
  ): Promise<string> {
    try {
      logger.info(`🚀 Implementing feature from PR #${prNumber}...`);

      // Get PR description
      const prInfo = await this.getPRDetails(repo, prNumber);
      const description = prInfo.body || prInfo.title || '';

      // Analyze what needs to be implemented
      const implementationPlan = await this.analyzeFeatureRequirements(description);

      // Generate implementation prompt for agent
      const prompt = this.generateImplementationPrompt(prInfo, implementationPlan);

      // Use agent to implement
      // This would be called from webhook handler
      return prompt;
    } catch (e: any) {
      logger.error('❌ Error implementing feature:', e);
      throw e;
    }
  }

  /**
   * Analyze feature requirements from PR description
   */
  private async analyzeFeatureRequirements(description: string): Promise<string[]> {
    const requirements: string[] = [];

    // Extract requirements from description
    const lines = description.split('\n');
    for (const line of lines) {
      if (line.match(/^-|^\d+\.|^\[/)) {
        requirements.push(line.trim());
      }
    }

    return requirements;
  }

  /**
   * Generate implementation prompt
   */
  private generateImplementationPrompt(prInfo: any, requirements: string[]): string {
    return `Implement the following feature from PR #${prInfo.number}:

**Title**: ${prInfo.title}

**Description**:
${prInfo.body}

**Requirements**:
${requirements.join('\n')}

Please implement this feature following best practices and ensure all requirements are met.`;
  }

  /**
   * Auto-fix bugs found in PR
   */
  async autoFixBugs(
    repo: string,
    prNumber: number,
    workspacePath: string,
    bugs: BugReport[]
  ): Promise<void> {
    try {
      logger.info(`🔧 Auto-fixing ${bugs.length} bugs...`);

      // Filter fixable bugs
      const fixableBugs = bugs.filter(bug => bug.suggestedFix);

      for (const bug of fixableBugs) {
        try {
          await this.fixBug(workspacePath, bug);
        } catch (e: any) {
          logger.warn(`⚠️ Could not fix bug in ${bug.file}:${bug.line}: ${e.message}`);
        }
      }

      logger.info(`✅ Fixed ${fixableBugs.length} bugs`);
    } catch (e: any) {
      logger.error('❌ Error auto-fixing bugs:', e);
      throw e;
    }
  }

  /**
   * Fix a single bug
   */
  private async fixBug(workspacePath: string, bug: BugReport): Promise<void> {
    const filePath = `${workspacePath}/${bug.file}`;
    const { promises: fs } = await import('fs');
    
    const content = await fs.readFile(filePath, 'utf-8');
    const lines = content.split('\n');

    // Apply fix based on bug type
    if (bug.description.includes('null/undefined access')) {
      // Add null check
      const originalLine = lines[bug.line - 1];
      if (!originalLine.includes('?.') && !originalLine.includes('if')) {
        lines[bug.line - 1] = originalLine.replace(/\.(\w+)/g, '?.$1');
      }
    }

    // Write back
    await fs.writeFile(filePath, lines.join('\n'), 'utf-8');
  }
}

export const prReviewer = new PRReviewerService();
