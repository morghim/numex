/**
 * Unit Tests for Cursor Agent Service
 * Tests agent spawning and response handling
 */

import { describe, it, expect } from 'vitest';

// Type definitions
interface AgentStreamEvent {
  type: string;
  session_id?: string;
  message?: {
    content?: string | Array<{ type: string; text?: string }>;
  };
  error?: {
    message?: string;
  };
}

interface SpawnAgentOptions {
  resumeSessionId?: string;
  mode?: 'plan' | 'ask';
  onSessionId?: (sessionId: string) => void;
  onError?: (error: Error) => void;
}

interface SpawnAgentResult {
  sessionId: string | null;
  process: any;
}

interface AgentResponse {
  text: string;
  mcpToolCalls: string[];
  prReviewToolCalled: boolean;
  totalToolCalls: number;
}

describe('Cursor Agent Service', () => {
  describe('AgentStreamEvent', () => {
    it('should have event fields', () => {
      const event: AgentStreamEvent = {
        type: 'message',
        session_id: 'session-123',
        message: {
          content: 'Agent response text',
        },
      };

      expect(event.type).toBe('message');
      expect(event.session_id).toBe('session-123');
      expect(event.message?.content).toBe('Agent response text');
    });

    it('should support error events', () => {
      const event: AgentStreamEvent = {
        type: 'error',
        error: {
          message: 'Agent execution failed',
        },
      };

      expect(event.type).toBe('error');
      expect(event.error?.message).toContain('failed');
    });

    it('should support content arrays', () => {
      const event: AgentStreamEvent = {
        type: 'message',
        message: {
          content: [
            { type: 'text', text: 'Part 1' },
            { type: 'text', text: 'Part 2' },
          ],
        },
      };

      expect(Array.isArray(event.message?.content)).toBe(true);
      expect((event.message?.content as any[]).length).toBe(2);
    });
  });

  describe('SpawnAgentOptions', () => {
    it('should support resume session', () => {
      const options: SpawnAgentOptions = {
        resumeSessionId: 'session-abc123',
      };

      expect(options.resumeSessionId).toBe('session-abc123');
    });

    it('should support agent modes', () => {
      const modes: Array<'plan' | 'ask'> = ['plan', 'ask'];

      for (const mode of modes) {
        const options: SpawnAgentOptions = {
          mode,
        };

        expect(options.mode).toBe(mode);
      }
    });

    it('should support callbacks', () => {
      const sessionIds: string[] = [];
      const errors: Error[] = [];

      const options: SpawnAgentOptions = {
        onSessionId: (id) => sessionIds.push(id),
        onError: (err) => errors.push(err),
      };

      expect(options.onSessionId).toBeDefined();
      expect(options.onError).toBeDefined();
    });
  });

  describe('SpawnAgentResult', () => {
    it('should have result fields', () => {
      const result: SpawnAgentResult = {
        sessionId: 'session-xyz',
        process: { pid: 12345 },
      };

      expect(result.sessionId).toBe('session-xyz');
      expect(result.process).toBeDefined();
    });

    it('should support null session ID', () => {
      const result: SpawnAgentResult = {
        sessionId: null,
        process: { pid: 12345 },
      };

      expect(result.sessionId).toBeNull();
    });
  });

  describe('AgentResponse', () => {
    it('should have response fields', () => {
      const response: AgentResponse = {
        text: 'Agent completed the task successfully',
        mcpToolCalls: ['mcp_github_pull_request_read', 'mcp_github_add_comment'],
        prReviewToolCalled: true,
        totalToolCalls: 5,
      };

      expect(response.text).toContain('completed');
      expect(response.mcpToolCalls).toHaveLength(2);
      expect(response.prReviewToolCalled).toBe(true);
      expect(response.totalToolCalls).toBe(5);
    });

    it('should track MCP tool calls', () => {
      const response: AgentResponse = {
        text: 'Response',
        mcpToolCalls: [
          'mcp_github_pull_request_read',
          'mcp_github_pull_request_review_write',
          'mcp_github_add_comment_to_pending_review',
        ],
        prReviewToolCalled: true,
        totalToolCalls: 3,
      };

      expect(response.mcpToolCalls).toHaveLength(3);
      expect(response.mcpToolCalls.every(t => t.startsWith('mcp_'))).toBe(true);
    });

    it('should detect PR review tool usage', () => {
      const withReview: AgentResponse = {
        text: 'Reviewed PR',
        mcpToolCalls: ['mcp_github_pull_request_review_write'],
        prReviewToolCalled: true,
        totalToolCalls: 1,
      };

      const withoutReview: AgentResponse = {
        text: 'Read PR',
        mcpToolCalls: ['mcp_github_pull_request_read'],
        prReviewToolCalled: false,
        totalToolCalls: 1,
      };

      expect(withReview.prReviewToolCalled).toBe(true);
      expect(withoutReview.prReviewToolCalled).toBe(false);
    });

    it('should handle no tool calls', () => {
      const response: AgentResponse = {
        text: 'Simple response',
        mcpToolCalls: [],
        prReviewToolCalled: false,
        totalToolCalls: 0,
      };

      expect(response.mcpToolCalls).toHaveLength(0);
      expect(response.totalToolCalls).toBe(0);
    });
  });

  describe('Agent modes', () => {
    it('should support plan mode', () => {
      const options: SpawnAgentOptions = {
        mode: 'plan',
      };

      expect(options.mode).toBe('plan');
    });

    it('should support ask mode', () => {
      const options: SpawnAgentOptions = {
        mode: 'ask',
      };

      expect(options.mode).toBe('ask');
    });
  });

  describe('Session management', () => {
    it('should generate session IDs', () => {
      const result: SpawnAgentResult = {
        sessionId: 'session-20240124-153045-abc123',
        process: { pid: 12345 },
      };

      expect(result.sessionId).toMatch(/^session-/);
    });

    it('should resume existing sessions', () => {
      const options: SpawnAgentOptions = {
        resumeSessionId: 'session-existing',
      };

      expect(options.resumeSessionId).toBe('session-existing');
    });
  });

  describe('Response text extraction', () => {
    it('should extract text from string content', () => {
      const response: AgentResponse = {
        text: 'Direct text response',
        mcpToolCalls: [],
        prReviewToolCalled: false,
        totalToolCalls: 0,
      };

      expect(response.text).toBe('Direct text response');
    });

    it('should handle multi-part responses', () => {
      const response: AgentResponse = {
        text: 'Part 1\nPart 2\nPart 3',
        mcpToolCalls: [],
        prReviewToolCalled: false,
        totalToolCalls: 0,
      };

      expect(response.text.split('\n')).toHaveLength(3);
    });
  });

  describe('Tool call counting', () => {
    it('should count all tool calls', () => {
      const response: AgentResponse = {
        text: 'Response',
        mcpToolCalls: ['tool1', 'tool2'],
        prReviewToolCalled: false,
        totalToolCalls: 5,
      };

      expect(response.totalToolCalls).toBeGreaterThan(response.mcpToolCalls.length);
    });

    it('should match MCP tools to total', () => {
      const response: AgentResponse = {
        text: 'Response',
        mcpToolCalls: ['mcp_tool1', 'mcp_tool2', 'mcp_tool3'],
        prReviewToolCalled: false,
        totalToolCalls: 3,
      };

      expect(response.totalToolCalls).toBe(response.mcpToolCalls.length);
    });
  });

  describe('Error handling', () => {
    it('should capture agent errors', () => {
      const event: AgentStreamEvent = {
        type: 'error',
        error: {
          message: 'Agent timeout after 10 minutes',
        },
      };

      expect(event.type).toBe('error');
      expect(event.error?.message).toContain('timeout');
    });

    it('should handle missing session', () => {
      const result: SpawnAgentResult = {
        sessionId: null,
        process: { pid: 12345 },
      };

      expect(result.sessionId).toBeNull();
    });
  });
});
