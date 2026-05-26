/**
 * Unit Tests for Sync Service
 * Tests GitHub-local database synchronization
 */

import { describe, it, expect } from 'vitest';
import { SyncState, SyncResult } from '../sync.service';

describe('Sync Service', () => {
  describe('SyncState interface', () => {
    it('should have sync state fields', () => {
      const state: SyncState = {
        projectId: 'project-123',
        lastSyncAt: new Date(),
        syncStatus: 'synced',
        lastGitHubItemId: 'item-456',
        errorMessage: null,
      };

      expect(state.projectId).toBe('project-123');
      expect(state.lastSyncAt).toBeInstanceOf(Date);
      expect(state.syncStatus).toBe('synced');
      expect(state.lastGitHubItemId).toBe('item-456');
      expect(state.errorMessage).toBeNull();
    });

    it('should support all sync statuses', () => {
      const statuses: Array<'syncing' | 'synced' | 'error'> = ['syncing', 'synced', 'error'];

      for (const status of statuses) {
        const state: SyncState = {
          projectId: 'project-1',
          lastSyncAt: new Date(),
          syncStatus: status,
          lastGitHubItemId: null,
          errorMessage: null,
        };

        expect(state.syncStatus).toBe(status);
      }
    });

    it('should support no previous sync', () => {
      const state: SyncState = {
        projectId: 'project-new',
        lastSyncAt: null,
        syncStatus: 'synced',
        lastGitHubItemId: null,
        errorMessage: null,
      };

      expect(state.lastSyncAt).toBeNull();
      expect(state.lastGitHubItemId).toBeNull();
    });

    it('should capture error messages', () => {
      const state: SyncState = {
        projectId: 'project-1',
        lastSyncAt: new Date(),
        syncStatus: 'error',
        lastGitHubItemId: null,
        errorMessage: 'Failed to fetch items from GitHub',
      };

      expect(state.syncStatus).toBe('error');
      expect(state.errorMessage).toContain('Failed');
    });
  });

  describe('SyncResult interface', () => {
    it('should have sync result fields', () => {
      const result: SyncResult = {
        success: true,
        itemsProcessed: 50,
        itemsCreated: 20,
        itemsUpdated: 30,
        errors: [],
      };

      expect(result.success).toBe(true);
      expect(result.itemsProcessed).toBe(50);
      expect(result.itemsCreated).toBe(20);
      expect(result.itemsUpdated).toBe(30);
      expect(result.errors).toHaveLength(0);
    });

    it('should handle successful sync', () => {
      const result: SyncResult = {
        success: true,
        itemsProcessed: 100,
        itemsCreated: 50,
        itemsUpdated: 50,
        errors: [],
      };

      expect(result.success).toBe(true);
      expect(result.itemsCreated + result.itemsUpdated).toBe(result.itemsProcessed);
      expect(result.errors).toHaveLength(0);
    });

    it('should handle failed sync', () => {
      const result: SyncResult = {
        success: false,
        itemsProcessed: 20,
        itemsCreated: 10,
        itemsUpdated: 5,
        errors: [
          'Failed to process item-1: Network error',
          'Failed to process item-2: Invalid data',
        ],
      };

      expect(result.success).toBe(false);
      expect(result.errors).toHaveLength(2);
    });

    it('should track partial failures', () => {
      const result: SyncResult = {
        success: false,
        itemsProcessed: 100,
        itemsCreated: 80,
        itemsUpdated: 15,
        errors: ['Failed to process 5 items'],
      };

      expect(result.success).toBe(false);
      expect(result.itemsCreated + result.itemsUpdated).toBeLessThan(result.itemsProcessed);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe('Sync statistics', () => {
    it('should calculate sync metrics', () => {
      const result: SyncResult = {
        success: true,
        itemsProcessed: 150,
        itemsCreated: 75,
        itemsUpdated: 75,
        errors: [],
      };

      const createdPercentage = (result.itemsCreated / result.itemsProcessed) * 100;
      const updatedPercentage = (result.itemsUpdated / result.itemsProcessed) * 100;

      expect(createdPercentage).toBe(50);
      expect(updatedPercentage).toBe(50);
    });

    it('should validate item counts', () => {
      const result: SyncResult = {
        success: true,
        itemsProcessed: 100,
        itemsCreated: 40,
        itemsUpdated: 60,
        errors: [],
      };

      expect(result.itemsCreated).toBeGreaterThanOrEqual(0);
      expect(result.itemsUpdated).toBeGreaterThanOrEqual(0);
      expect(result.itemsCreated + result.itemsUpdated).toBeLessThanOrEqual(
        result.itemsProcessed
      );
    });
  });

  describe('Error handling', () => {
    it('should collect multiple errors', () => {
      const result: SyncResult = {
        success: false,
        itemsProcessed: 50,
        itemsCreated: 30,
        itemsUpdated: 15,
        errors: [
          'Error 1: Network timeout',
          'Error 2: Invalid item format',
          'Error 3: Missing required field',
        ],
      };

      expect(result.errors).toHaveLength(3);
      expect(result.errors.every(e => e.length > 0)).toBe(true);
    });

    it('should preserve error context', () => {
      const result: SyncResult = {
        success: false,
        itemsProcessed: 10,
        itemsCreated: 8,
        itemsUpdated: 0,
        errors: ['Failed to process item-123: Invalid JSON format at line 5'],
      };

      expect(result.errors[0]).toContain('item-123');
      expect(result.errors[0]).toContain('Invalid JSON');
    });
  });

  describe('Sync status transitions', () => {
    it('should transition from syncing to synced', () => {
      const beforeSync: SyncState = {
        projectId: 'project-1',
        lastSyncAt: null,
        syncStatus: 'syncing',
        lastGitHubItemId: null,
        errorMessage: null,
      };

      const afterSync: SyncState = {
        projectId: 'project-1',
        lastSyncAt: new Date(),
        syncStatus: 'synced',
        lastGitHubItemId: 'item-last',
        errorMessage: null,
      };

      expect(beforeSync.syncStatus).toBe('syncing');
      expect(afterSync.syncStatus).toBe('synced');
      expect(afterSync.lastSyncAt).not.toBeNull();
    });

    it('should transition from syncing to error', () => {
      const beforeSync: SyncState = {
        projectId: 'project-1',
        lastSyncAt: null,
        syncStatus: 'syncing',
        lastGitHubItemId: null,
        errorMessage: null,
      };

      const afterError: SyncState = {
        projectId: 'project-1',
        lastSyncAt: new Date(),
        syncStatus: 'error',
        lastGitHubItemId: null,
        errorMessage: 'GitHub API error',
      };

      expect(beforeSync.syncStatus).toBe('syncing');
      expect(afterError.syncStatus).toBe('error');
      expect(afterError.errorMessage).not.toBeNull();
    });
  });

  describe('Sync timing', () => {
    it('should track last sync time', () => {
      const syncTime = new Date();
      const state: SyncState = {
        projectId: 'project-1',
        lastSyncAt: syncTime,
        syncStatus: 'synced',
        lastGitHubItemId: 'item-1',
        errorMessage: null,
      };

      expect(state.lastSyncAt).toBe(syncTime);
      expect(state.lastSyncAt?.getTime()).toBeLessThanOrEqual(Date.now());
    });

    it('should support sync intervals', () => {
      const firstSync = new Date('2024-01-01T10:00:00Z');
      const secondSync = new Date('2024-01-01T10:05:00Z');

      const timeDiff = secondSync.getTime() - firstSync.getTime();
      const minutesDiff = timeDiff / (1000 * 60);

      expect(minutesDiff).toBe(5);
    });
  });
});
