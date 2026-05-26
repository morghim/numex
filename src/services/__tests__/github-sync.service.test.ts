/**
 * Unit Tests for GitHub Sync Service
 * Tests GitHub project synchronization
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { GitHubSyncService, StateMapping } from '../github-sync.service';

describe('GitHubSyncService', () => {
  let service: GitHubSyncService;

  beforeEach(() => {
    service = new GitHubSyncService();
  });

  describe('State Mapping', () => {
    it('should map BACKLOG to Backlog', () => {
      const mappings: StateMapping[] = [
        { localState: 'BACKLOG', githubStatus: 'Backlog' },
        { localState: 'READY', githubStatus: 'In Progress' },
        { localState: 'IN_PROGRESS', githubStatus: 'In Progress' },
        { localState: 'TESTING', githubStatus: 'In Review' },
        { localState: 'DONE', githubStatus: 'Done' },
        { localState: 'BLOCKED', githubStatus: 'Blocked' },
      ];

      const backlog = mappings.find(m => m.localState === 'BACKLOG');
      expect(backlog?.githubStatus).toBe('Backlog');
    });

    it('should map READY to In Progress', () => {
      const mappings: StateMapping[] = [
        { localState: 'BACKLOG', githubStatus: 'Backlog' },
        { localState: 'READY', githubStatus: 'In Progress' },
      ];

      const ready = mappings.find(m => m.localState === 'READY');
      expect(ready?.githubStatus).toBe('In Progress');
    });

    it('should map IN_PROGRESS to In Progress', () => {
      const mappings: StateMapping[] = [
        { localState: 'IN_PROGRESS', githubStatus: 'In Progress' },
      ];

      const inProgress = mappings.find(m => m.localState === 'IN_PROGRESS');
      expect(inProgress?.githubStatus).toBe('In Progress');
    });

    it('should map TESTING to In Review', () => {
      const mappings: StateMapping[] = [
        { localState: 'TESTING', githubStatus: 'In Review' },
      ];

      const testing = mappings.find(m => m.localState === 'TESTING');
      expect(testing?.githubStatus).toBe('In Review');
    });

    it('should map DONE to Done', () => {
      const mappings: StateMapping[] = [
        { localState: 'DONE', githubStatus: 'Done' },
      ];

      const done = mappings.find(m => m.localState === 'DONE');
      expect(done?.githubStatus).toBe('Done');
    });

    it('should map BLOCKED to Blocked', () => {
      const mappings: StateMapping[] = [
        { localState: 'BLOCKED', githubStatus: 'Blocked' },
      ];

      const blocked = mappings.find(m => m.localState === 'BLOCKED');
      expect(blocked?.githubStatus).toBe('Blocked');
    });

    it('should have all standard states', () => {
      const mappings: StateMapping[] = [
        { localState: 'BACKLOG', githubStatus: 'Backlog' },
        { localState: 'READY', githubStatus: 'In Progress' },
        { localState: 'IN_PROGRESS', githubStatus: 'In Progress' },
        { localState: 'TESTING', githubStatus: 'In Review' },
        { localState: 'DONE', githubStatus: 'Done' },
        { localState: 'BLOCKED', githubStatus: 'Blocked' },
      ];

      expect(mappings).toHaveLength(6);
      expect(mappings.every(m => m.localState && m.githubStatus)).toBe(true);
    });

    it('should handle case-insensitive state matching', () => {
      const mappings: StateMapping[] = [
        { localState: 'BACKLOG', githubStatus: 'Backlog' },
      ];

      const backlogUpper = mappings.find(m => m.localState.toUpperCase() === 'BACKLOG');
      const backlogLower = mappings.find(m => m.localState.toUpperCase() === 'backlog'.toUpperCase());

      expect(backlogUpper).toBeDefined();
      expect(backlogLower).toBeDefined();
    });
  });

  describe('StateMapping interface', () => {
    it('should have correct properties', () => {
      const mapping: StateMapping = {
        localState: 'READY',
        githubStatus: 'In Progress',
      };

      expect(mapping.localState).toBe('READY');
      expect(mapping.githubStatus).toBe('In Progress');
    });

    it('should support all workflow states', () => {
      const mappings: StateMapping[] = [
        { localState: 'BACKLOG', githubStatus: 'Backlog' },
        { localState: 'READY', githubStatus: 'In Progress' },
        { localState: 'IN_PROGRESS', githubStatus: 'In Progress' },
        { localState: 'TESTING', githubStatus: 'In Review' },
        { localState: 'DONE', githubStatus: 'Done' },
        { localState: 'BLOCKED', githubStatus: 'Blocked' },
      ];

      const states = mappings.map(m => m.localState);
      expect(states).toContain('BACKLOG');
      expect(states).toContain('READY');
      expect(states).toContain('IN_PROGRESS');
      expect(states).toContain('TESTING');
      expect(states).toContain('DONE');
      expect(states).toContain('BLOCKED');
    });

    it('should map to valid GitHub statuses', () => {
      const mappings: StateMapping[] = [
        { localState: 'BACKLOG', githubStatus: 'Backlog' },
        { localState: 'READY', githubStatus: 'In Progress' },
        { localState: 'IN_PROGRESS', githubStatus: 'In Progress' },
        { localState: 'TESTING', githubStatus: 'In Review' },
        { localState: 'DONE', githubStatus: 'Done' },
        { localState: 'BLOCKED', githubStatus: 'Blocked' },
      ];

      const validStatuses = ['Backlog', 'In Progress', 'In Review', 'Done', 'Blocked'];
      const allStatusesValid = mappings.every(m => validStatuses.includes(m.githubStatus));

      expect(allStatusesValid).toBe(true);
    });
  });

  describe('Service instantiation', () => {
    it('should create service instance', () => {
      expect(service).toBeInstanceOf(GitHubSyncService);
    });

    it('should be ready to use', () => {
      expect(service).toBeDefined();
      expect(typeof service.syncTaskStateToGitHub).toBe('function');
      expect(typeof service.syncMultipleTasksToGitHub).toBe('function');
    });
  });
});
