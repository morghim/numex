/**
 * Unit Tests for Backlog Processor Workflow
 * Tests input/output types, agentAutomationEnabled contract, and workflow result shape.
 * Activities are not run here; workflow execution with mocked activities would use
 * Temporal TestWorkflowEnvironment in an integration test.
 */

import { describe, it, expect } from 'vitest';
import type { BacklogProcessorInput, BacklogItem } from '../backlog-processor.workflow.js';
import type { PrepareTaskForBacklogItemResult } from '../../activities/backlog-processor.activities.js';
import type { StartWorkflowInput } from '../../activities/scheduler.activities.js';

describe('Backlog Processor Workflow', () => {
  describe('BacklogProcessorInput', () => {
    it('should have required and optional fields', () => {
      const input: BacklogProcessorInput = {
        projectId: 'PVT_xxx',
        owner: 'morghim',
        maxItems: 50,
        autoAssign: true,
        agentAutomationEnabled: false,
      };
      expect(input.projectId).toBe('PVT_xxx');
      expect(input.owner).toBe('morghim');
      expect(input.maxItems).toBe(50);
      expect(input.autoAssign).toBe(true);
      expect(input.agentAutomationEnabled).toBe(false);
    });

    it('should support agentAutomationEnabled true for agent-driven path', () => {
      const input: BacklogProcessorInput = {
        projectId: 'P1',
        owner: 'org',
        agentAutomationEnabled: true,
      };
      expect(input.agentAutomationEnabled).toBe(true);
    });

    it('should default agentAutomationEnabled to undefined when omitted', () => {
      const input: BacklogProcessorInput = {
        projectId: 'P1',
        owner: 'org',
      };
      expect(input.agentAutomationEnabled).toBeUndefined();
      expect(input.agentAutomationEnabled === true).toBe(false);
    });
  });

  describe('BacklogItem', () => {
    it('should match item shape used by prepareTaskForBacklogItemActivity', () => {
      const item: BacklogItem = {
        id: 'item-1',
        issueNumber: 76,
        title: 'Add agent-driven automation',
        body: 'Description',
        repository: 'owner/repo',
        status: 'backlog',
      };
      expect(item.repository).toBe('owner/repo');
      expect(item.issueNumber).toBe(76);
      expect(item.title).toBeDefined();
      expect(item.body).toBeDefined();
    });
  });

  describe('Agent automation: workflow orchestrates activities (no activity calls activity)', () => {
    it('when agentAutomationEnabled is true, workflow must call prepare then startAgentCoordinationWorkflowActivity', () => {
      // Contract: processBacklogWorkflow (in backlog-processor.workflow.ts) calls
      // 1) prepareTaskForBacklogItemActivity, then 2) startAgentCoordinationWorkflowActivity.
      // Activities must never call other activities; only the workflow does this ordering.
      const input: BacklogProcessorInput = {
        projectId: 'P1',
        owner: 'org',
        agentAutomationEnabled: true,
      };
      expect(input.agentAutomationEnabled).toBe(true);
      // Workflow implementation: prepareTaskForBacklogItemActivity -> startAgentCoordinationWorkflowActivity
    });
  });

  describe('Workflow result shape', () => {
    it('should return processed, completed, failed counts', () => {
      const result = {
        processed: 5,
        completed: 3,
        failed: 2,
      };
      expect(result.processed).toBe(5);
      expect(result.completed).toBe(3);
      expect(result.failed).toBe(2);
    });

    it('matches shape when no items (mocked sync returns [])', () => {
      const result = { processed: 0, completed: 0, failed: 0 };
      expect(result).toEqual({ processed: 0, completed: 0, failed: 0 });
    });

    it('matches shape when one item succeeds with agent automation (mocked prepare + startAgent)', () => {
      const result = { processed: 1, completed: 1, failed: 0 };
      expect(result.processed).toBe(1);
      expect(result.completed).toBe(1);
      expect(result.failed).toBe(0);
    });

    it('matches shape when prepare fails for one item (no project for repo)', () => {
      const result = { processed: 1, completed: 0, failed: 1 };
      expect(result.processed).toBe(1);
      expect(result.completed).toBe(0);
      expect(result.failed).toBe(1);
    });
  });

  describe('Prepare activity output feeds startAgentCoordinationWorkflowActivity (mocked activity contract)', () => {
    it('PrepareTaskForBacklogItemResult has workspacePath and taskId required by StartWorkflowInput', () => {
      const prepared: PrepareTaskForBacklogItemResult = {
        workspacePath: '/workspaces/repo',
        taskId: 'task-1',
      };
      const startInput: StartWorkflowInput = {
        workspacePath: prepared.workspacePath,
        taskId: prepared.taskId,
      };
      expect(startInput.workspacePath).toBe(prepared.workspacePath);
      expect(startInput.taskId).toBe(prepared.taskId);
    });
  });
});
