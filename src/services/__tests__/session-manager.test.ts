/**
 * Unit Tests for Session Manager
 * Tests session management and persistence
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { promises as fs } from 'fs';
import path from 'path';
import { SessionManager } from '../session-manager';

// Mock fs module
vi.mock('fs', () => ({
  existsSync: vi.fn(() => true),
  mkdirSync: vi.fn(),
  promises: {
    readFile: vi.fn(),
    writeFile: vi.fn(),
    access: vi.fn(),
  },
}));

vi.mock('../config', () => ({
  config: {
    sessionsFile: '/test/sessions.json',
  },
}));

describe('SessionManager', () => {
  let manager: SessionManager;

  beforeEach(() => {
    vi.clearAllMocks();
    manager = new SessionManager('/test/sessions.json');
  });

  describe('loadSessions', () => {
    it('should load sessions from file', async () => {
      const mockSessions = {
        'owner/repo#123': {
          sessionId: 'session-abc',
          repo: 'owner/repo',
          issueNum: 123,
          createdAt: '2026-01-24T00:00:00.000Z',
          lastUpdated: '2026-01-24T01:00:00.000Z',
        },
      };

      vi.mocked(fs.readFile).mockResolvedValue(JSON.stringify(mockSessions));

      const result = await manager.loadSessions();

      expect(result).toEqual(mockSessions);
      expect(fs.readFile).toHaveBeenCalledWith('/test/sessions.json', 'utf-8');
    });

    it('should return empty object when file does not exist', async () => {
      const error: any = new Error('File not found');
      error.code = 'ENOENT';
      vi.mocked(fs.readFile).mockRejectedValue(error);

      const result = await manager.loadSessions();

      expect(result).toEqual({});
    });

    it('should return empty object on parse error', async () => {
      vi.mocked(fs.readFile).mockResolvedValue('invalid json');

      const result = await manager.loadSessions();

      expect(result).toEqual({});
    });

    it('should handle empty file', async () => {
      vi.mocked(fs.readFile).mockResolvedValue('{}');

      const result = await manager.loadSessions();

      expect(result).toEqual({});
    });
  });

  describe('saveSessions', () => {
    it('should save sessions to file', async () => {
      vi.mocked(fs.writeFile).mockResolvedValue(undefined);

      const sessions = {
        'owner/repo#123': {
          sessionId: 'session-abc',
          repo: 'owner/repo',
          issueNum: 123,
          createdAt: '2026-01-24T00:00:00.000Z',
          lastUpdated: '2026-01-24T01:00:00.000Z',
        },
      };

      await manager.saveSessions(sessions);

      expect(fs.writeFile).toHaveBeenCalledWith(
        '/test/sessions.json',
        JSON.stringify(sessions, null, 2),
        'utf-8'
      );
    });

    it('should throw error on write failure', async () => {
      vi.mocked(fs.writeFile).mockRejectedValue(new Error('Write failed'));

      await expect(manager.saveSessions({})).rejects.toThrow('Write failed');
    });

    it('should format JSON with indentation', async () => {
      vi.mocked(fs.writeFile).mockResolvedValue(undefined);

      await manager.saveSessions({ 'test': { sessionId: 'id' } as any });

      const writeCall = vi.mocked(fs.writeFile).mock.calls[0];
      expect(writeCall[1]).toContain('\n');
      expect(writeCall[1]).toContain('  '); // Indentation
    });
  });

  describe('getSessionId', () => {
    it('should get session ID for existing issue', async () => {
      const mockSessions = {
        'owner/repo#123': {
          sessionId: 'session-abc',
          repo: 'owner/repo',
          issueNum: 123,
        },
      };

      vi.mocked(fs.readFile).mockResolvedValue(JSON.stringify(mockSessions));

      const result = await manager.getSessionId('owner/repo', 123);

      expect(result).toBe('session-abc');
    });

    it('should return null for non-existent issue', async () => {
      vi.mocked(fs.readFile).mockResolvedValue(JSON.stringify({}));

      const result = await manager.getSessionId('owner/repo', 999);

      expect(result).toBeNull();
    });

    it('should return null on error', async () => {
      vi.mocked(fs.readFile).mockRejectedValue(new Error('Read error'));

      const result = await manager.getSessionId('owner/repo', 123);

      expect(result).toBeNull();
    });
  });

  describe('getSessionInfo', () => {
    it('should get full session info', async () => {
      const mockSessions = {
        'owner/repo#123': {
          sessionId: 'session-abc',
          repo: 'owner/repo',
          issueNum: 123,
          snapshotWorkspacePath: '/path/to/snapshot',
          createdAt: '2026-01-24T00:00:00.000Z',
          lastUpdated: '2026-01-24T01:00:00.000Z',
        },
      };

      vi.mocked(fs.readFile).mockResolvedValue(JSON.stringify(mockSessions));

      const result = await manager.getSessionInfo('owner/repo', 123);

      expect(result).not.toBeNull();
      expect(result?.sessionId).toBe('session-abc');
      expect(result?.repo).toBe('owner/repo');
      expect(result?.issueNum).toBe(123);
      expect(result?.snapshotWorkspacePath).toBe('/path/to/snapshot');
    });

    it('should return null for non-existent session', async () => {
      vi.mocked(fs.readFile).mockResolvedValue(JSON.stringify({}));

      const result = await manager.getSessionInfo('owner/repo', 999);

      expect(result).toBeNull();
    });

    it('should return null on load error', async () => {
      vi.mocked(fs.readFile).mockRejectedValue(new Error('Read error'));

      const result = await manager.getSessionInfo('owner/repo', 123);

      expect(result).toBeNull();
    });
  });

  describe('saveSession', () => {
    it('should save new session', async () => {
      vi.mocked(fs.readFile).mockResolvedValue(JSON.stringify({}));
      vi.mocked(fs.writeFile).mockResolvedValue(undefined);

      await manager.saveSession('owner/repo', 123, 'session-abc', '/path/to/snapshot');

      expect(fs.writeFile).toHaveBeenCalled();
      const savedData = JSON.parse(vi.mocked(fs.writeFile).mock.calls[0][1] as string);
      
      expect(savedData['owner/repo#123']).toBeDefined();
      expect(savedData['owner/repo#123'].sessionId).toBe('session-abc');
    });

    it('should update existing session', async () => {
      const existingSessions = {
        'owner/repo#123': {
          sessionId: 'old-session',
          repo: 'owner/repo',
          issueNum: 123,
          createdAt: '2026-01-01T00:00:00.000Z',
          lastUpdated: '2026-01-01T00:00:00.000Z',
        },
      };

      vi.mocked(fs.readFile).mockResolvedValue(JSON.stringify(existingSessions));
      vi.mocked(fs.writeFile).mockResolvedValue(undefined);

      await manager.saveSession('owner/repo', 123, 'new-session');

      const savedData = JSON.parse(vi.mocked(fs.writeFile).mock.calls[0][1] as string);
      
      expect(savedData['owner/repo#123'].sessionId).toBe('new-session');
      expect(savedData['owner/repo#123'].createdAt).toBe('2026-01-01T00:00:00.000Z'); // Preserved
    });

    it('should throw on save error', async () => {
      vi.mocked(fs.readFile).mockResolvedValue(JSON.stringify({}));
      vi.mocked(fs.writeFile).mockRejectedValue(new Error('Write failed'));

      await expect(
        manager.saveSession('owner/repo', 123, 'session-abc')
      ).rejects.toThrow('Write failed');
    });
  });

  describe('initialize', () => {
    it('should initialize existing sessions file', async () => {
      vi.mocked(fs.readFile).mockResolvedValue(JSON.stringify({}));
      vi.mocked(fs.access).mockResolvedValue(undefined);

      await manager.initialize();

      expect(fs.access).toHaveBeenCalledWith('/test/sessions.json');
      expect(fs.writeFile).not.toHaveBeenCalled();
    });

    it('should create sessions file if it does not exist', async () => {
      vi.mocked(fs.readFile).mockResolvedValue(JSON.stringify({}));
      vi.mocked(fs.access).mockRejectedValue(new Error('Not found'));
      vi.mocked(fs.writeFile).mockResolvedValue(undefined);

      await manager.initialize();

      expect(fs.writeFile).toHaveBeenCalledWith(
        '/test/sessions.json',
        JSON.stringify({}, null, 2),
        'utf-8'
      );
    });

  });
});
