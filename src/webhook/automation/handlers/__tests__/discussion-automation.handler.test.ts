/**
 * Tests for discussion automation: handleDiscussionAutoDiscover.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handleDiscussionAutoDiscover } from '../discussion-automation.handler.js';
import { getWorkspaceAutomationConfig } from '../../workspace-config.js';
import { projectService } from '../../../../services/project.service.js';
import { maybeStartAutoPlanning } from '../../issue-automation.js';

vi.mock('../../workspace-config.js', () => ({
  getWorkspaceAutomationConfig: vi.fn(),
}));

vi.mock('../../../../services/project.service.js', () => ({
  projectService: {
    getProjectByGithubRepo: vi.fn(),
  },
}));

vi.mock('../../issue-automation.js', () => ({
  maybeStartAutoPlanning: vi.fn(),
}));

describe('handleDiscussionAutoDiscover', () => {
  beforeEach(() => {
    vi.mocked(getWorkspaceAutomationConfig).mockReset();
    vi.mocked(projectService.getProjectByGithubRepo).mockReset();
    vi.mocked(maybeStartAutoPlanning).mockReset();
  });

  it('does nothing when repository is missing', async () => {
    await handleDiscussionAutoDiscover({
      discussion: { body: 'See #123', number: 1 },
    });
    expect(getWorkspaceAutomationConfig).not.toHaveBeenCalled();
    expect(maybeStartAutoPlanning).not.toHaveBeenCalled();
  });

  it('does nothing when body has no issue reference', async () => {
    await handleDiscussionAutoDiscover({
      repository: { full_name: 'owner/repo' },
      discussion: { body: 'No issue here', number: 1 },
    });
    expect(getWorkspaceAutomationConfig).not.toHaveBeenCalled();
    expect(maybeStartAutoPlanning).not.toHaveBeenCalled();
  });

  it('extracts issue number from #123 in body', async () => {
    vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue({
      project: { workspacePath: '/ws' },
      agents: [],
    } as any);
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ autoDiscoverFromDiscussion: true } as any);
    vi.mocked(maybeStartAutoPlanning).mockResolvedValue(true);

    await handleDiscussionAutoDiscover(
      {
        repository: { full_name: 'owner/repo' },
        discussion: { body: 'Related to #42', number: 1 },
      },
      undefined
    );

    expect(maybeStartAutoPlanning).toHaveBeenCalledWith(
      'owner/repo',
      42,
      expect.objectContaining({ title: '', body: '', number: 42 }),
      '/ws'
    );
  });

  it('does nothing when workspace cannot be resolved', async () => {
    vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue(null);
    await handleDiscussionAutoDiscover(
      {
        repository: { full_name: 'owner/repo' },
        comment: { body: 'Fix #99' },
      },
      undefined
    );
    expect(getWorkspaceAutomationConfig).not.toHaveBeenCalled();
    expect(maybeStartAutoPlanning).not.toHaveBeenCalled();
  });

  it('does nothing when autoDiscoverFromDiscussion is false', async () => {
    vi.mocked(projectService.getProjectByGithubRepo).mockResolvedValue({
      project: { workspacePath: '/ws' },
      agents: [],
    } as any);
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ autoDiscoverFromDiscussion: false } as any);

    await handleDiscussionAutoDiscover(
      {
        repository: { full_name: 'owner/repo' },
        comment: { body: 'See #11' },
      },
      undefined
    );

    expect(maybeStartAutoPlanning).not.toHaveBeenCalled();
  });

  it('uses comment body when present (discussion_comment)', async () => {
    vi.mocked(getWorkspaceAutomationConfig).mockResolvedValue({ autoDiscoverFromDiscussion: true } as any);
    vi.mocked(maybeStartAutoPlanning).mockResolvedValue(true);

    await handleDiscussionAutoDiscover(
      {
        repository: { full_name: 'owner/repo' },
        discussion: { body: 'Old', number: 1 },
        comment: { body: 'New ref #7' },
      },
      '/ws'
    );

    expect(maybeStartAutoPlanning).toHaveBeenCalledWith('owner/repo', 7, expect.any(Object), '/ws');
  });
});
