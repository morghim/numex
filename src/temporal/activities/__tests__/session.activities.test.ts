/**
 * Unit Tests for Session Activities
 * Tests getOrCreateSessionIdActivity and connectSessionToIssueActivity
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { GetOrCreateSessionIdResult } from '../session.activities.js';

const mockGetSessionInfo = vi.fn();
const mockSaveSession = vi.fn();

vi.mock('../../../services/session-manager.js', () => ({
  sessionManager: {
    getSessionInfo: (...args: unknown[]) => mockGetSessionInfo(...args),
    saveSession: (...args: unknown[]) => mockSaveSession(...args),
  },
}));

describe('Session Activities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getOrCreateSessionIdActivity', () => {
    it('returns existing session when SessionManager has one with ses... ID', async () => {
      const existing = {
        sessionId: 'ses_existing-session-123',
        repo: 'owner/repo',
        issueNum: 42,
        snapshotWorkspacePath: '/snapshots/workspace',
      };
      mockGetSessionInfo.mockResolvedValue(existing);

      const { getOrCreateSessionIdActivity } = await import('../session.activities.js');
      const result = await getOrCreateSessionIdActivity('owner/repo', 42);

      expect(result).toEqual<GetOrCreateSessionIdResult>({
        sessionId: 'ses_existing-session-123',
        isNew: false,
        snapshotWorkspacePath: '/snapshots/workspace',
      });
      // Without agentWorkspacePath, falls back to legacy key
      expect(mockGetSessionInfo).toHaveBeenCalledWith('owner/repo', 42, undefined);
    });

    it('returns existing session scoped to workspace with ses... ID', async () => {
      const existing = {
        sessionId: 'ses_workspace-scoped-session',
        repo: 'owner/repo',
        issueNum: 42,
        snapshotWorkspacePath: '/agent-workspaces/frontend',
      };
      mockGetSessionInfo.mockResolvedValue(existing);

      const { getOrCreateSessionIdActivity } = await import('../session.activities.js');
      const result = await getOrCreateSessionIdActivity('owner/repo', 42, '/agent-workspaces/frontend');

      expect(result).toEqual<GetOrCreateSessionIdResult>({
        sessionId: 'ses_workspace-scoped-session',
        isNew: false,
        snapshotWorkspacePath: '/agent-workspaces/frontend',
      });
      expect(mockGetSessionInfo).toHaveBeenCalledWith('owner/repo', 42, '/agent-workspaces/frontend');
    });

    it('ignores legacy UUID session and returns new session when stored ID lacks ses... prefix', async () => {
      const existing = {
        sessionId: 'existing-no-path', // legacy UUID-style — not ses... prefix
        repo: 'owner/repo',
        issueNum: 7,
        createdAt: new Date().toISOString(),
        lastUpdated: new Date().toISOString(),
      };
      mockGetSessionInfo.mockResolvedValue(existing);

      const { getOrCreateSessionIdActivity } = await import('../session.activities.js');
      const result = await getOrCreateSessionIdActivity('owner/repo', 7);

      // Legacy IDs are ignored; activity returns empty string so opencode generates its own
      expect(result).toEqual<GetOrCreateSessionIdResult>({
        sessionId: '',
        isNew: true,
      });
      expect(mockGetSessionInfo).toHaveBeenCalledWith('owner/repo', 7, undefined);
    });

    it('returns new session with empty sessionId when SessionManager has none', async () => {
      mockGetSessionInfo.mockResolvedValue(null);

      const { getOrCreateSessionIdActivity } = await import('../session.activities.js');
      const result = await getOrCreateSessionIdActivity('owner/repo', 1);

      // New sessions return '' so opencode generates its own ses_... ID on first run
      expect(result.sessionId).toBe('');
      expect(result.isNew).toBe(true);
      expect(result.snapshotWorkspacePath).toBeUndefined();
      expect(mockGetSessionInfo).toHaveBeenCalledWith('owner/repo', 1, undefined);
    });

    it('throws when getSessionInfo fails', async () => {
      mockGetSessionInfo.mockRejectedValue(new Error('Storage error'));

      const { getOrCreateSessionIdActivity } = await import('../session.activities.js');
      await expect(getOrCreateSessionIdActivity('owner/repo', 1)).rejects.toThrow(
        'getOrCreateSessionId failed: Storage error'
      );
    });
  });

  describe('connectSessionToIssueActivity', () => {
    it('calls saveSession with repo, issue, sessionId (no workspace scope)', async () => {
      mockSaveSession.mockResolvedValue(undefined);

      const { connectSessionToIssueActivity } = await import('../session.activities.js');
      await connectSessionToIssueActivity('owner/repo', 10, 'session-xyz');

      expect(mockSaveSession).toHaveBeenCalledWith('owner/repo', 10, 'session-xyz', undefined, undefined);
    });

    it('calls saveSession with optional snapshotWorkspacePath', async () => {
      mockSaveSession.mockResolvedValue(undefined);

      const { connectSessionToIssueActivity } = await import('../session.activities.js');
      await connectSessionToIssueActivity(
        'owner/repo',
        5,
        'session-abc',
        '/path/to/snapshot/workspace'
      );

      expect(mockSaveSession).toHaveBeenCalledWith(
        'owner/repo',
        5,
        'session-abc',
        '/path/to/snapshot/workspace',
        undefined
      );
    });

    it('calls saveSession with workspace-scoped key', async () => {
      mockSaveSession.mockResolvedValue(undefined);

      const { connectSessionToIssueActivity } = await import('../session.activities.js');
      await connectSessionToIssueActivity(
        'owner/repo',
        5,
        'session-abc',
        '/agent-workspaces/frontend',
        '/agent-workspaces/frontend'
      );

      expect(mockSaveSession).toHaveBeenCalledWith(
        'owner/repo',
        5,
        'session-abc',
        '/agent-workspaces/frontend',
        '/agent-workspaces/frontend'
      );
    });

    it('throws when saveSession fails', async () => {
      mockSaveSession.mockRejectedValue(new Error('Write failed'));

      const { connectSessionToIssueActivity } = await import('../session.activities.js');
      await expect(
        connectSessionToIssueActivity('owner/repo', 1, 'session-id')
      ).rejects.toThrow('connectSessionToIssue failed: Write failed');
    });
  });
});
