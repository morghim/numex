/**
 * Unit tests for CLI prompt utilities
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'fs';
import * as path from 'path';
import inquirer from 'inquirer';
import {
  listAllWorkspacePaths,
  selectProject,
  selectTask,
  selectAgent,
  selectState,
} from '../prompts.js';

vi.mock('fs');
vi.mock('inquirer');
vi.mock('../../config/index.js', () => ({
  config: { workspacesDir: '/workspaces' },
}));

describe('CLI prompts', () => {
  let consoleSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  describe('listAllWorkspacePaths', () => {
    it('returns paths that have .opencode/database.db', async () => {
      vi.mocked(fs.readdir).mockImplementation(() =>
        Promise.resolve([
          { name: 'proj1', isDirectory: () => true } as fs.Dirent,
          { name: 'proj2', isDirectory: () => true } as fs.Dirent,
        ])
      );
      vi.mocked(fs.access)
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('no db'));

      const result = await listAllWorkspacePaths();
      expect(result.some((r) => r.endsWith('proj1'))).toBe(true);
      expect(result.length).toBeGreaterThanOrEqual(1);
    });

    it('skips non-directories', async () => {
      vi.mocked(fs.readdir).mockImplementation(() =>
        Promise.resolve([{ name: 'file.txt', isDirectory: () => false } as fs.Dirent])
      );
      vi.mocked(fs.access).mockRejectedValue(new Error('no db'));
      const result = await listAllWorkspacePaths();
      expect(result).toEqual([]);
    });

    it('ignores missing base directories', async () => {
      vi.mocked(fs.readdir).mockRejectedValue(new Error('ENOENT'));
      const result = await listAllWorkspacePaths();
      expect(result).toEqual([]);
    });

    it('deduplicates normalized paths', async () => {
      vi.mocked(fs.readdir).mockResolvedValue([
        { name: 'proj', isDirectory: () => true } as fs.Dirent,
      ]);
      vi.mocked(fs.access).mockResolvedValue(undefined);
      const result = await listAllWorkspacePaths();
      const normalized = result.map((p) => path.normalize(p));
      expect(new Set(normalized).size).toBe(normalized.length);
    });
  });

  describe('selectProject', () => {
    it('returns workspacePath when provided', async () => {
      const result = await selectProject('/given/path');
      expect(result).toBe('/given/path');
    });

    it('returns null and logs when no projects found', async () => {
      vi.mocked(fs.readdir).mockRejectedValue(new Error('ENOENT'));
      const result = await selectProject();
      expect(result).toBeNull();
      expect(consoleSpy).toHaveBeenCalledWith('No projects found. Please run: npm run init');
    });

    it('prompts and returns selected project when projects exist', async () => {
      vi.mocked(fs.readdir).mockResolvedValue([
        { name: 'proj1', isDirectory: () => true } as fs.Dirent,
      ]);
      vi.mocked(fs.access).mockResolvedValue(undefined);
      vi.mocked(inquirer.prompt).mockResolvedValueOnce({
        selectedProject: '/workspaces/proj1',
      });
      const result = await selectProject();
      expect(result).toBe('/workspaces/proj1');
      expect(inquirer.prompt).toHaveBeenCalled();
    });
  });

  describe('selectTask', () => {
    it('returns null and logs when tasks empty', async () => {
      const result = await selectTask('/ws', []);
      expect(result).toBeNull();
      expect(consoleSpy).toHaveBeenCalledWith('No tasks found');
    });

    it('prompts and returns selected task id', async () => {
      vi.mocked(inquirer.prompt).mockResolvedValueOnce({ selectedTask: 'task-1' });
      const tasks = [
        { id: 'task-1', title: 'Task One', state: 'ready' },
        { id: 'task-2', title: 'Task Two', state: 'done' },
      ];
      const result = await selectTask('/ws', tasks);
      expect(result).toBe('task-1');
      expect(inquirer.prompt).toHaveBeenCalled();
    });
  });

  describe('selectAgent', () => {
    it('returns null and logs when agents empty', async () => {
      const result = await selectAgent('/ws', []);
      expect(result).toBeNull();
      expect(consoleSpy).toHaveBeenCalledWith('No agents found');
    });

    it('prompts and returns selected agent id', async () => {
      vi.mocked(inquirer.prompt).mockResolvedValueOnce({ selectedAgent: 'agent-1' });
      const agents = [
        { id: 'agent-1', name: 'Planner', type: 'planner' },
        { id: 'agent-2', name: 'Coder', type: 'coder' },
      ];
      const result = await selectAgent('/ws', agents);
      expect(result).toBe('agent-1');
      expect(inquirer.prompt).toHaveBeenCalled();
    });
  });

  describe('selectState', () => {
    it('prompts and returns selected state', async () => {
      vi.mocked(inquirer.prompt).mockResolvedValueOnce({ selectedState: 'in_progress' });
      const result = await selectState('ready');
      expect(result).toBe('in_progress');
      expect(inquirer.prompt).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            name: 'selectedState',
            default: 'ready',
            choices: expect.any(Array),
          }),
        ])
      );
    });

    it('includes standard states in choices', async () => {
      let capturedChoices: { value: string }[] = [];
      vi.mocked(inquirer.prompt).mockImplementation((async (questions: unknown) => {
        const q = Array.isArray(questions) ? questions[0] : questions;
        capturedChoices = (q as { choices?: { value: string }[] }).choices ?? [];
        return { selectedState: 'done' };
      }) as typeof inquirer.prompt);
      await selectState();
      const values = capturedChoices.map((c) => c.value);
      expect(values).toContain('backlog');
      expect(values).toContain('in_progress');
      expect(values).toContain('done');
      expect(values).toContain('blocked');
      expect(values).toContain('review');
    });
  });
});
