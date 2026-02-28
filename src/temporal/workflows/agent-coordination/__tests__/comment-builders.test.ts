/**
 * Unit tests for agent-coordination comment builders
 */

import { describe, it, expect } from 'vitest';
import {
  buildWorkspaceInstructions,
  buildWorkspaceInstructionsResuming,
  buildStartComment,
  buildCompletionComment,
  buildWorkflowGuidanceLines,
  buildWorkflowGuidanceLinesResuming,
} from '../comment-builders.js';

describe('comment-builders', () => {
  describe('buildStartComment', () => {
    it('includes "In progress" status line', () => {
      const out = buildStartComment({
        agentName: 'Test Agent',
        agentType: 'developer',
        task: { id: 't1', title: 'Fix bug', description: null } as any,
        workspaceLabel: 'ws-1',
        isShortTask: true,
        planLines: ['Step 1', 'Step 2'],
      });
      expect(out).toContain('Agent Started');
      expect(out).toContain('Status:** In progress');
      expect(out).toContain('Test Agent');
      expect(out).toContain('Fix bug');
    });
  });

  describe('buildWorkspaceInstructions', () => {
    it('includes workspace path and strict rules', () => {
      const out = buildWorkspaceInstructions('/workspace/proj');
      expect(out).toContain('/workspace/proj');
      expect(out).toContain('CRITICAL: WORKSPACE RULES');
      expect(out).toContain('MUST ONLY');
    });
  });

  describe('buildWorkspaceInstructionsResuming', () => {
    it('returns short reference with workspace path', () => {
      const out = buildWorkspaceInstructionsResuming('/workspace/proj');
      expect(out).toContain('Same as previous turn');
      expect(out).toContain('/workspace/proj');
      expect(out).toContain('MCP and workspace rules unchanged');
      expect(out.length).toBeLessThan(buildWorkspaceInstructions('/workspace/proj').length);
    });
  });

  describe('buildWorkflowGuidanceLines', () => {
    it('includes self-verification instructions for agent', () => {
      const lines = buildWorkflowGuidanceLines(false, 42, null);
      expect(lines).toContain('BEFORE finishing your work, you MUST run these verification steps inside your workspace:');
      expect(lines.some((l) => l.includes('yarn build'))).toBe(true);
      expect(lines.some((l) => l.includes('yarn lint'))).toBe(true);
      expect(lines.some((l) => l.includes('yarn test'))).toBe(true);
      expect(lines.some((l) => l.includes('Only consider your work complete when build, lint, and tests all pass'))).toBe(true);
      expect(lines.some((l) => l.includes('Do NOT skip verification'))).toBe(true);
    });

    it('includes conventional commits and long-task PR guidance when not short task', () => {
      const lines = buildWorkflowGuidanceLines(false, 1, null);
      expect(lines.some((l) => l.includes('conventional commits'))).toBe(true);
      expect(lines.some((l) => l.includes('draft PR'))).toBe(true);
    });

    it('includes commit, push, and PR-from-workspace-template steps for long task before verification', () => {
      const lines = buildWorkflowGuidanceLines(false, 42, null);
      expect(lines.some((l) => l.includes('BEFORE running verification'))).toBe(true);
      expect(lines.some((l) => l.includes('Commit your changes') && l.includes('push'))).toBe(true);
      expect(lines.some((l) => l.includes('PR template') && l.includes('workspace'))).toBe(true);
      expect(lines.some((l) => l.includes('change details'))).toBe(true);
      expect(lines.some((l) => l.includes('BEFORE finishing your work'))).toBe(true);
    });

    it('includes short-task guidance when isShortTask is true', () => {
      const lines = buildWorkflowGuidanceLines(true, null, null);
      expect(lines.some((l) => l.includes('short task'))).toBe(true);
      expect(lines.some((l) => l.includes('commit directly'))).toBe(true);
    });
  });

  describe('buildWorkflowGuidanceLinesResuming', () => {
    it('includes compact build+lint+test reminder', () => {
      const lines = buildWorkflowGuidanceLinesResuming(false, 42);
      expect(lines.some((l) => l.includes('Before finishing: run build + lint + test'))).toBe(true);
    });

    it('includes issue reference when githubIssueNumber provided', () => {
      const lines = buildWorkflowGuidanceLinesResuming(false, 10);
      expect(lines.some((l) => l.includes('issue #10') || l.includes('#10'))).toBe(true);
    });
  });

  describe('buildCompletionComment', () => {
    const baseTask = { id: 't1', title: 'Fix bug', description: null } as any;

    it('includes agent and task when no checks', () => {
      const out = buildCompletionComment({
        agentName: 'Dev Agent',
        agentType: 'developer',
        task: baseTask,
        isShortTask: false,
      });
      expect(out).toContain('Agent Completed');
      expect(out).toContain('Dev Agent');
      expect(out).toContain('Fix bug');
    });

    it('includes checks line when verifyFixResult provided and all passed', () => {
      const out = buildCompletionComment({
        agentName: 'Dev Agent',
        agentType: 'developer',
        task: baseTask,
        isShortTask: false,
        verifyFixResult: {
          allPassed: true,
          buildPassed: true,
          lintPassed: true,
          testsPassed: true,
          fixAttempts: 0,
        },
      });
      expect(out).toContain('build ✅');
      expect(out).toContain('lint ✅');
      expect(out).toContain('tests ✅');
      expect(out).not.toContain('Verify-fix:');
    });

    it('includes verify-fix attempt line when fixAttempts > 0', () => {
      const out = buildCompletionComment({
        agentName: 'Dev Agent',
        agentType: 'developer',
        task: baseTask,
        isShortTask: false,
        verifyFixResult: {
          allPassed: true,
          buildPassed: true,
          lintPassed: true,
          testsPassed: true,
          fixAttempts: 2,
          fixedOnAttempt: 2,
        },
      });
      expect(out).toContain('Verify-fix:');
      expect(out).toContain('fixed on attempt 2');
    });

    it('shows failed checks when verifyFixResult has failures', () => {
      const out = buildCompletionComment({
        agentName: 'Dev Agent',
        agentType: 'developer',
        task: baseTask,
        isShortTask: false,
        verifyFixResult: {
          allPassed: false,
          buildPassed: true,
          lintPassed: false,
          testsPassed: true,
          fixAttempts: 3,
        },
      });
      expect(out).toContain('build ✅');
      expect(out).toContain('lint ❌');
      expect(out).toContain('tests ✅');
    });

    it('includes PR line when prInfo provided', () => {
      const out = buildCompletionComment({
        agentName: 'Dev Agent',
        agentType: 'developer',
        task: baseTask,
        isShortTask: false,
        prInfo: { number: 5, url: 'https://github.com/r/pull/5', title: 'Fix bug' },
      });
      expect(out).toContain('PR: #5');
      expect(out).toContain('https://github.com/r/pull/5');
    });
  });
});
