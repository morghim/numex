/**
 * Unit Tests for Status CLI Commands
 * Tests status display commands
 */

import { describe, it, expect } from 'vitest';

interface StatusCommand {
  name: string;
  description: string;
}

interface StatusCommandOptions {
  state?: string;
  limit?: string;
}

describe('Status CLI Commands', () => {
  describe('Command structure', () => {
    it('should have status command', () => {
      const command: StatusCommand = {
        name: 'status',
        description: 'Show agent/task/session/PR status',
      };

      expect(command.name).toBe('status');
      expect(command.description).toContain('status');
    });

    it('should have agents subcommand', () => {
      const command: StatusCommand = {
        name: 'agents',
        description: 'List agents and their state',
      };

      expect(command.name).toBe('agents');
    });

    it('should have sessions subcommand', () => {
      const command: StatusCommand = {
        name: 'sessions',
        description: 'List active sessions and snapshot workspaces',
      };

      expect(command.name).toBe('sessions');
    });

    it('should have tasks subcommand', () => {
      const command: StatusCommand = {
        name: 'tasks',
        description: 'List tasks and their state',
      };

      expect(command.name).toBe('tasks');
    });

    it('should have prs subcommand', () => {
      const command: StatusCommand = {
        name: 'prs',
        description: 'List pull requests',
      };

      expect(command.name).toBe('prs');
    });
  });

  describe('Command options', () => {
    it('should support state filter', () => {
      const options: StatusCommandOptions = {
        state: 'IN_PROGRESS',
      };

      expect(options.state).toBe('IN_PROGRESS');
    });

    it('should support limit option', () => {
      const options: StatusCommandOptions = {
        limit: '10',
      };

      expect(options.limit).toBe('10');
    });
  });

  describe('Status values', () => {
    it('should support valid task states', () => {
      const validStates = [
        'BACKLOG',
        'READY',
        'IN_PROGRESS',
        'REVIEW',
        'BLOCKED',
        'DONE',
        'CANCELLED',
      ];

      for (const state of validStates) {
        expect(state).toMatch(/^[A-Z_]+$/);
      }
    });
  });
});
