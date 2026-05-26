/**
 * Contract/type tests for backlog-processor and pr-fix workflows
 */
import { describe, it, expect } from 'vitest';
import type {
  BacklogProcessorInput,
  BacklogItem,
} from '../backlog-processor.workflow.js';
import type {
  PRFixWorkflowInput,
  PRFixWorkflowOutput,
} from '../pr-fix.workflow.js';

describe('Backlog-Processor Workflow', () => {
  describe('BacklogProcessorInput', () => {
    it('has required projectId and owner, optional maxItems and autoAssign', () => {
      const input: BacklogProcessorInput = {
        projectId: 'proj-1',
        owner: 'acme',
      };
      expect(input.projectId).toBe('proj-1');
      expect(input.owner).toBe('acme');
      const full: BacklogProcessorInput = {
        projectId: 'p',
        owner: 'o',
        maxItems: 20,
        autoAssign: false,
      };
      expect(full.maxItems).toBe(20);
      expect(full.autoAssign).toBe(false);
    });
  });

  describe('BacklogItem', () => {
    it('has id, issueNumber, title, body, repository, status', () => {
      const item: BacklogItem = {
        id: '1',
        issueNumber: 42,
        title: 'Fix bug',
        body: 'Body',
        repository: 'owner/repo',
        status: 'Todo',
      };
      expect(item.issueNumber).toBe(42);
      expect(item.repository).toBe('owner/repo');
    });
  });
});

describe('PR-Fix Workflow', () => {
  describe('PRFixWorkflowInput', () => {
    it('has required repo, prNumber, workspacePath, optional commandKey', () => {
      const input: PRFixWorkflowInput = {
        repo: 'owner/repo',
        prNumber: 7,
        workspacePath: '/workspace',
      };
      expect(input.repo).toBe('owner/repo');
      expect(input.prNumber).toBe(7);
      const withKey: PRFixWorkflowInput = {
        ...input,
        commandKey: 'owner-repo:pr:7:/fix-pr',
      };
      expect(withKey.commandKey).toBeDefined();
    });
  });

  describe('PRFixWorkflowOutput', () => {
    it('has success, fixesPushed, agentRan, optional error', () => {
      const out: PRFixWorkflowOutput = {
        success: true,
        fixesPushed: true,
        agentRan: true,
      };
      expect(out.success).toBe(true);
      expect(out.fixesPushed).toBe(true);
      const failed: PRFixWorkflowOutput = {
        success: false,
        fixesPushed: false,
        agentRan: false,
        error: 'Merge conflict',
      };
      expect(failed.error).toBe('Merge conflict');
    });
  });
});
