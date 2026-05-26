/**
 * Unit Tests for GitHub MCP Prompt Enhancement Utilities
 * Tests GitHub MCP prompt enhancements for PR reviews
 */

import { describe, it, expect } from 'vitest';
import { getGitHubMCPInstructions, enhancePromptWithGitHubMCP } from '../prompt-github-mcp';

describe('GitHub MCP Prompt Enhancement Utilities', () => {
  describe('enhancePromptWithGitHubMCP', () => {
    it('should prepend base prompt and append GitHub MCP instructions', () => {
      const base = 'Review this PR for security issues.';
      const result = enhancePromptWithGitHubMCP(base, 'owner/repo', 42);
      expect(result).toContain(base);
      expect(result).toContain('GitHub MCP Server Integration');
      expect(result).toContain('owner/repo');
      expect(result.split('\n\n')[0]).toBe(base);
    });
  });

  describe('getGitHubMCPInstructions', () => {
    it('should return GitHub MCP instructions', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 123);

      expect(instructions).toContain('GitHub MCP Server Integration');
      expect(instructions).toBeDefined();
      expect(instructions.length).toBeGreaterThan(0);
    });

    it('should include available operations', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('Available GitHub MCP Operations');
      expect(instructions).toContain('Get Pull Request Details');
      expect(instructions).toContain('List Pull Request Files');
      expect(instructions).toContain('Get File Contents');
      expect(instructions).toContain('Search Code');
      expect(instructions).toContain('Get Pull Request Diff');
      expect(instructions).toContain('Submit Review');
    });

    it('should include review requirements', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('Review Requirements');
      expect(instructions).toContain('comprehensive review');
    });

    it('should include business logic review criteria', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('Business Logic Review');
      expect(instructions).toContain('intended feature correctly');
      expect(instructions).toContain('edge cases');
      expect(instructions).toContain('logical errors');
    });

    it('should include code quality review criteria', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('Code Quality Review');
      expect(instructions).toContain('Code style');
      expect(instructions).toContain('consistency');
      expect(instructions).toContain('maintainability');
      expect(instructions).toContain('Documentation');
    });

    it('should include security review criteria', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('Security Review');
      expect(instructions).toContain('Input validation');
      expect(instructions).toContain('SQL injection');
      expect(instructions).toContain('XSS vulnerabilities');
      expect(instructions).toContain('Authentication');
      expect(instructions).toContain('Sensitive data');
    });

    it('should include technical review criteria', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('Technical Review');
      expect(instructions).toContain('Performance');
      expect(instructions).toContain('Error handling');
      expect(instructions).toContain('Testing coverage');
      expect(instructions).toContain('Breaking changes');
    });

    it('should include review process steps', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('Review Process');
      expect(instructions).toContain('Gather Information');
      expect(instructions).toContain('Analyze Changes');
      expect(instructions).toContain('Create Review');
    });

    it('should emphasize diff usage', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('CRITICAL for creating before/after code snippets');
      expect(instructions).toContain('pull_request_read');
      expect(instructions).toContain('get_diff');
    });

    it('should include review submission guidance', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('pull_request_review_write');
      expect(instructions).toContain('APPROVE');
      expect(instructions).toContain('REQUEST_CHANGES');
      expect(instructions).toContain('COMMENT');
    });

    it('should mention inline comments', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('Inline comments');
      expect(instructions).toContain('specific lines');
    });

    it('should guide information gathering', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('get_pull_request');
      expect(instructions).toContain('list_pull_request_files');
      expect(instructions).toContain('get_file_contents');
      expect(instructions).toContain('search_code');
    });

    it('should include PR metadata guidance', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('Title, description, author');
      expect(instructions).toContain('Base and head branches');
      expect(instructions).toContain('Commits, files changed');
    });

    it('should guide file analysis', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('File paths and status');
      expect(instructions).toContain('added/modified/deleted');
      expect(instructions).toContain('Additions and deletions');
    });

    it('should emphasize comprehensive coverage', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      const businessCount = (instructions.match(/Business/g) || []).length;
      const securityCount = (instructions.match(/Security/g) || []).length;
      const qualityCount = (instructions.match(/Quality/g) || []).length;

      expect(businessCount).toBeGreaterThan(0);
      expect(securityCount).toBeGreaterThan(0);
      expect(qualityCount).toBeGreaterThan(0);
    });

    it('should provide structured workflow', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      const steps = ['1.', '2.', '3.'];
      for (const step of steps) {
        expect(instructions).toContain(step);
      }
    });

    it('should work with different repo formats', () => {
      const repos = ['owner/repo', 'org/project', 'user/my-app'];

      for (const repo of repos) {
        const instructions = getGitHubMCPInstructions(repo, 1);
        expect(instructions).toContain('GitHub MCP Server');
      }
    });

    it('should work with different PR numbers', () => {
      const prNumbers = [1, 50, 123, 999];

      for (const prNumber of prNumbers) {
        const instructions = getGitHubMCPInstructions('owner/repo', prNumber);
        expect(instructions).toContain('GitHub MCP Server');
      }
    });

    it('should include vulnerability categories', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('SQL injection');
      expect(instructions).toContain('XSS');
      expect(instructions).toContain('Sensitive data exposure');
      expect(instructions).toContain('Dependency vulnerabilities');
    });

    it('should guide context gathering', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('Related files for context');
      expect(instructions).toContain('Base branch versions');
      expect(instructions).toContain('Configuration files');
    });

    it('should emphasize completeness', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('comprehensive');
      expect(instructions).toContain('carefully');
      expect(instructions).toContain('all');
    });
  });

  describe('Review quality guidelines', () => {
    it('should promote thorough analysis', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('Review each file change carefully');
      expect(instructions).toContain('Check for business logic correctness');
      expect(instructions).toContain('Identify code quality issues');
      expect(instructions).toContain('Scan for security vulnerabilities');
    });

    it('should guide review organization', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      expect(instructions).toContain('Organize findings by category');
      expect(instructions).toContain('business');
      expect(instructions).toContain('code');
      expect(instructions).toContain('security');
      expect(instructions).toContain('technical');
    });

    it('should include all critical aspects', () => {
      const instructions = getGitHubMCPInstructions('owner/repo', 1);

      const criticalAspects = [
        'Business Logic',
        'Code Quality',
        'Security',
        'Technical',
      ];

      for (const aspect of criticalAspects) {
        expect(instructions).toContain(aspect);
      }
    });
  });
});
