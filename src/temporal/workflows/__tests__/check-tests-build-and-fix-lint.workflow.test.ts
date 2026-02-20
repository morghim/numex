/**
 * Contract/type tests for check-tests, build-and-fix, and lint workflows
 */
import { describe, it, expect } from 'vitest';
import type { CheckTestsWorkflowInput, CheckTestsWorkflowOutput } from '../check-tests.workflow.js';
import type { BuildAndFixWorkflowInput, BuildAndFixWorkflowOutput } from '../build-and-fix.workflow.js';
import type { LintWorkflowInput, LintWorkflowOutput } from '../lint.workflow.js';

describe('Check-Tests Workflow', () => {
  describe('CheckTestsWorkflowInput', () => {
    it('has required fields and mode', () => {
      const input: CheckTestsWorkflowInput = {
        repo: 'owner/repo',
        issueNum: 1,
        workspacePath: '/workspace',
        isPR: true,
        mode: 'tests-default',
        command: '/tests',
      };
      expect(input.repo).toBe('owner/repo');
      expect(input.mode).toBe('tests-default');
      expect(['check', 'tests-default', 'tests-full']).toContain(input.mode);
    });
  });

  describe('CheckTestsWorkflowOutput', () => {
    it('has success and optional checksOk, error', () => {
      const out: CheckTestsWorkflowOutput = { success: true, checksOk: true };
      expect(out.success).toBe(true);
      expect(out.checksOk).toBe(true);
    });
    it('supports error on failure', () => {
      const out: CheckTestsWorkflowOutput = { success: false, error: 'Build failed' };
      expect(out.error).toBe('Build failed');
    });
  });
});

describe('Build-and-Fix Workflow', () => {
  describe('BuildAndFixWorkflowInput', () => {
    it('has required fields and optional taskListId, resumeSessionId', () => {
      const input: BuildAndFixWorkflowInput = {
        repo: 'a/b',
        issueNum: 2,
        workspacePath: '/ws',
        isPR: false,
      };
      expect(input.repo).toBe('a/b');
      expect(input.issueNum).toBe(2);
      const withOpts: BuildAndFixWorkflowInput = {
        ...input,
        taskListId: 'list-1',
        resumeSessionId: 'session-1',
      };
      expect(withOpts.taskListId).toBe('list-1');
      expect(withOpts.resumeSessionId).toBe('session-1');
    });
  });

  describe('BuildAndFixWorkflowOutput', () => {
    it('has success and optional buildOk, agentRan, prCreated, prUrl, fixesPushed, error', () => {
      const out: BuildAndFixWorkflowOutput = {
        success: true,
        buildOk: true,
        agentRan: false,
        prCreated: false,
      };
      expect(out.success).toBe(true);
      expect(out.buildOk).toBe(true);
    });
  });
});

describe('Lint Workflow', () => {
  describe('LintWorkflowInput', () => {
    it('has required repo, issueNum, workspacePath, isPR', () => {
      const input: LintWorkflowInput = {
        repo: 'x/y',
        issueNum: 3,
        workspacePath: '/app',
        isPR: true,
      };
      expect(input.repo).toBe('x/y');
      expect(input.issueNum).toBe(3);
    });
  });

  describe('LintWorkflowOutput', () => {
    it('has success and optional lintOk, error', () => {
      const out: LintWorkflowOutput = { success: true, lintOk: true };
      expect(out.success).toBe(true);
      expect(out.lintOk).toBe(true);
    });
  });
});
