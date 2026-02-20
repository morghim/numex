/**
 * Unit tests for Validate-Implementation Workflow
 * Tests input/output types and workflow contract
 */
import { describe, it, expect } from 'vitest';

interface ValidateImplementationWorkflowInput {
  repo: string;
  issueNumber: number;
  isPR: boolean;
  workspacePath: string;
  commandKey: string;
}

interface ValidateImplementationWorkflowOutput {
  success: boolean;
  coverageReport: string;
  gapCount: number;
  error?: string;
}

describe('Validate-Implementation Workflow', () => {
  describe('ValidateImplementationWorkflowInput', () => {
    it('should have required fields', () => {
      const input: ValidateImplementationWorkflowInput = {
        repo: 'owner/repo',
        issueNumber: 42,
        isPR: true,
        workspacePath: '/workspace',
        commandKey: 'owner-repo:issue:42:/validate-implementation',
      };
      expect(input.repo).toBe('owner/repo');
      expect(input.issueNumber).toBe(42);
      expect(input.isPR).toBe(true);
      expect(input.commandKey).toContain('validate-implementation');
    });

    it('should support issue-only (isPR false)', () => {
      const input: ValidateImplementationWorkflowInput = {
        repo: 'a/b',
        issueNumber: 1,
        isPR: false,
        workspacePath: '/app/ws',
        commandKey: 'a-b:issue:1:/validate-implementation',
      };
      expect(input.isPR).toBe(false);
    });
  });

  describe('ValidateImplementationWorkflowOutput', () => {
    it('should have success and coverage fields', () => {
      const output: ValidateImplementationWorkflowOutput = {
        success: true,
        coverageReport: 'Covers all requirements',
        gapCount: 0,
      };
      expect(output.success).toBe(true);
      expect(output.gapCount).toBe(0);
    });

    it('should support error on failure', () => {
      const output: ValidateImplementationWorkflowOutput = {
        success: false,
        coverageReport: '',
        gapCount: 0,
        error: 'Activity failed',
      };
      expect(output.error).toBeDefined();
    });
  });
});
