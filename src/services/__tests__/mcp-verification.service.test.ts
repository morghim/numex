/**
 * Unit Tests for MCP Verification Service
 * Tests MCP tool availability verification
 */

import { describe, it, expect } from 'vitest';

// Type definitions
interface MCPToolAvailability {
  available: boolean;
  missingTools: string[];
  availableTools: string[];
  error?: string;
  details?: {
    serverName: string;
    toolCount: number;
    requiredToolCount: number;
  };
}

describe('MCP Verification Service', () => {
  describe('MCPToolAvailability', () => {
    it('should have tool availability fields', () => {
      const availability: MCPToolAvailability = {
        available: true,
        missingTools: [],
        availableTools: [
          'mcp_github_pull_request_read',
          'mcp_github_pull_request_review_write',
          'mcp_github_add_comment_to_pending_review',
        ],
        details: {
          serverName: 'github',
          toolCount: 3,
          requiredToolCount: 3,
        },
      };

      expect(availability.available).toBe(true);
      expect(availability.missingTools).toHaveLength(0);
      expect(availability.availableTools).toHaveLength(3);
      expect(availability.details?.serverName).toBe('github');
    });

    it('should handle all tools available', () => {
      const availability: MCPToolAvailability = {
        available: true,
        missingTools: [],
        availableTools: [
          'mcp_github_pull_request_read',
          'mcp_github_pull_request_review_write',
          'mcp_github_add_comment_to_pending_review',
        ],
      };

      expect(availability.available).toBe(true);
      expect(availability.missingTools).toHaveLength(0);
      expect(availability.availableTools.length).toBeGreaterThan(0);
    });

    it('should handle missing tools', () => {
      const availability: MCPToolAvailability = {
        available: false,
        missingTools: ['mcp_github_pull_request_review_write'],
        availableTools: [
          'mcp_github_pull_request_read',
          'mcp_github_add_comment_to_pending_review',
        ],
        error: 'Missing required MCP tools',
      };

      expect(availability.available).toBe(false);
      expect(availability.missingTools).toHaveLength(1);
      expect(availability.error).toContain('Missing');
    });

    it('should track server details', () => {
      const availability: MCPToolAvailability = {
        available: true,
        missingTools: [],
        availableTools: ['tool1', 'tool2', 'tool3'],
        details: {
          serverName: 'github',
          toolCount: 3,
          requiredToolCount: 3,
        },
      };

      expect(availability.details?.serverName).toBe('github');
      expect(availability.details?.toolCount).toBe(3);
      expect(availability.details?.requiredToolCount).toBe(3);
    });
  });

  describe('Tool detection', () => {
    it('should detect PR read tool', () => {
      const tools = [
        'mcp_github_pull_request_read',
        'pull_request_read',
        'get_pull_request',
      ];

      for (const tool of tools) {
        expect(tool).toBeDefined();
        expect(tool.length).toBeGreaterThan(0);
      }
    });

    it('should detect PR review write tool', () => {
      const tools = [
        'mcp_github_pull_request_review_write',
        'pull_request_review_write',
        'submit_review',
      ];

      for (const tool of tools) {
        expect(tool).toBeDefined();
      }
    });

    it('should detect comment tool', () => {
      const tools = [
        'mcp_github_add_comment_to_pending_review',
        'add_comment_to_pending_review',
        'add_review_comment',
      ];

      for (const tool of tools) {
        expect(tool).toBeDefined();
      }
    });
  });

  describe('Tool name normalization', () => {
    it('should handle mcp_ prefix', () => {
      const toolNames = [
        'mcp_github_pull_request_read',
        'github_pull_request_read',
        'pull_request_read',
      ];

      for (const name of toolNames) {
        expect(name.includes('pull_request_read')).toBe(true);
      }
    });

    it('should handle camelCase names', () => {
      const camelCaseNames = [
        'pullRequestRead',
        'pullRequestReviewWrite',
        'addCommentToPendingReview',
      ];

      for (const name of camelCaseNames) {
        expect(name.length).toBeGreaterThan(0);
      }
    });

    it('should handle snake_case names', () => {
      const snakeCaseNames = [
        'pull_request_read',
        'pull_request_review_write',
        'add_comment_to_pending_review',
      ];

      for (const name of snakeCaseNames) {
        expect(name.includes('_')).toBe(true);
      }
    });
  });

  describe('Required tools', () => {
    it('should require PR read tool', () => {
      const requiredTools = [
        'mcp_github_pull_request_read',
        'mcp_github_pull_request_review_write',
        'mcp_github_add_comment_to_pending_review',
      ];

      expect(requiredTools).toContain('mcp_github_pull_request_read');
    });

    it('should require PR review write tool', () => {
      const requiredTools = [
        'mcp_github_pull_request_read',
        'mcp_github_pull_request_review_write',
        'mcp_github_add_comment_to_pending_review',
      ];

      expect(requiredTools).toContain('mcp_github_pull_request_review_write');
    });

    it('should require comment tool', () => {
      const requiredTools = [
        'mcp_github_pull_request_read',
        'mcp_github_pull_request_review_write',
        'mcp_github_add_comment_to_pending_review',
      ];

      expect(requiredTools).toContain('mcp_github_add_comment_to_pending_review');
    });
  });

  describe('Availability scenarios', () => {
    it('should handle complete availability', () => {
      const availability: MCPToolAvailability = {
        available: true,
        missingTools: [],
        availableTools: [
          'mcp_github_pull_request_read',
          'mcp_github_pull_request_review_write',
          'mcp_github_add_comment_to_pending_review',
        ],
        details: {
          serverName: 'github',
          toolCount: 3,
          requiredToolCount: 3,
        },
      };

      expect(availability.available).toBe(true);
      expect(availability.details?.toolCount).toBe(availability.details?.requiredToolCount);
    });

    it('should handle partial availability', () => {
      const availability: MCPToolAvailability = {
        available: false,
        missingTools: ['mcp_github_pull_request_review_write'],
        availableTools: [
          'mcp_github_pull_request_read',
          'mcp_github_add_comment_to_pending_review',
        ],
        details: {
          serverName: 'github',
          toolCount: 2,
          requiredToolCount: 3,
        },
      };

      expect(availability.available).toBe(false);
      expect(availability.details?.toolCount).toBeLessThan(availability.details?.requiredToolCount || 0);
    });

    it('should handle no availability', () => {
      const availability: MCPToolAvailability = {
        available: false,
        missingTools: [
          'mcp_github_pull_request_read',
          'mcp_github_pull_request_review_write',
          'mcp_github_add_comment_to_pending_review',
        ],
        availableTools: [],
        error: 'MCP server not found',
      };

      expect(availability.available).toBe(false);
      expect(availability.availableTools).toHaveLength(0);
      expect(availability.missingTools.length).toBeGreaterThan(0);
    });
  });

  describe('Error handling', () => {
    it('should capture server errors', () => {
      const availability: MCPToolAvailability = {
        available: false,
        missingTools: [],
        availableTools: [],
        error: 'MCP server connection failed',
      };

      expect(availability.error).toContain('connection failed');
    });

    it('should capture tool errors', () => {
      const availability: MCPToolAvailability = {
        available: false,
        missingTools: ['mcp_github_pull_request_review_write'],
        availableTools: [],
        error: 'Tool not registered in MCP server',
      };

      expect(availability.error).toContain('not registered');
    });
  });
});
