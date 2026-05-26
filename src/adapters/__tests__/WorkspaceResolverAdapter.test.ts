/**
 * Unit tests for WorkspaceResolverAdapter (real cases with mocked projectService).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WorkspaceResolverAdapter, workspaceResolver } from '../WorkspaceResolverAdapter.js';
import { projectService } from '../../services/project.service.js';

vi.mock('../../services/project.service.js', () => ({
  projectService: {
    getProjectByGithubRepo: vi.fn(),
  },
}));

describe('WorkspaceResolverAdapter', () => {
  let adapter: WorkspaceResolverAdapter;

  beforeEach(() => {
    vi.mocked(projectService.getProjectByGithubRepo).mockReset();
    adapter = new WorkspaceResolverAdapter();
  });

  it('returns workspacePathOverride when provided and non-empty', async () => {
    const result = await adapter.resolve('owner/repo', '/custom/workspace');
    expect(result).toBe('/custom/workspace');
    expect(projectService.getProjectByGithubRepo).not.toHaveBeenCalled();
  });

  it('returns workspacePathOverride when trimmed and non-empty', async () => {
    const result = await adapter.resolve('owner/repo', '  /path/with/spaces  ');
    expect(result).toBe('  /path/with/spaces  ');
    expect(projectService.getProjectByGithubRepo).not.toHaveBeenCalled();
  });

  it('returns undefined when override is empty string', async () => {
    vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue(null);

    const result = await adapter.resolve('owner/repo', '');
    expect(projectService.getProjectByGithubRepo).toHaveBeenCalledWith('owner/repo');
    expect(result).toBeUndefined();
  });

  it('returns undefined when override is whitespace only', async () => {
    vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue(null);

    const result = await adapter.resolve('owner/repo', '   ');
    expect(projectService.getProjectByGithubRepo).toHaveBeenCalledWith('owner/repo');
    expect(result).toBeUndefined();
  });

  it('returns project workspacePath when project exists and no override', async () => {
    vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue({
      project: {
        id: 'proj-1',
        name: 'My Project',
        workspacePath: '/workspaces/my-project',
        githubRepo: 'owner/repo',
      },
      agents: [],
    } as any);

    const result = await adapter.resolve('owner/repo');
    expect(result).toBe('/workspaces/my-project');
    expect(projectService.getProjectByGithubRepo).toHaveBeenCalledWith('owner/repo');
  });

  it('returns undefined when project does not exist', async () => {
    vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue(null);

    const result = await adapter.resolve('unknown/other');
    expect(result).toBeUndefined();
  });

  it('returns undefined when project exists but workspacePath is null', async () => {
    vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue({
      project: {
        id: 'proj-1',
        name: 'Proj',
        workspacePath: null as any,
        githubRepo: 'owner/repo',
      },
      agents: [],
    } as any);

    const result = await adapter.resolve('owner/repo');
    expect(result).toBeUndefined();
  });
});

describe('workspaceResolver singleton', () => {
  beforeEach(() => {
    vi.mocked(projectService.getProjectByGithubRepo).mockReset();
  });

  it('is an instance of WorkspaceResolverAdapter', () => {
    expect(workspaceResolver).toBeInstanceOf(WorkspaceResolverAdapter);
  });

  it('resolve works with override', async () => {
    const result = await workspaceResolver.resolve('a/b', '/override');
    expect(result).toBe('/override');
  });
});
