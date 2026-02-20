/**
 * Unit tests for agent-coordination comment builders
 */

import { describe, it, expect } from 'vitest';
import {
  buildWorkspaceInstructions,
  buildWorkspaceInstructionsResuming,
  buildStartComment,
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
});
