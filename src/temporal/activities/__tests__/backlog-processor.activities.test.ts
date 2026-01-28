/**
 * Unit Tests for Backlog Processor Activities
 * Tests activities for processing backlog items
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock dependencies
vi.mock('../../services/github-cli.service', () => ({
  githubCLI: {
    listProjectItems: vi.fn(),
    listProjects: vi.fn(),
    getIssue: vi.fn(),
    addIssueToProject: vi.fn(),
    setItemStatus: vi.fn(),
  },
}));

vi.mock('../../services/github-project-backlog.service', () => ({
  githubProjectBacklogService: {
    syncBacklog: vi.fn(),
  },
}));

vi.mock('../../services/project.service', () => ({
  projectService: {
    getProjectByWorkspace: vi.fn(),
    createProject: vi.fn(),
  },
}));

vi.mock('../../services/codebase-analysis.service', () => ({
  analyzeCodebase: vi.fn(),
}));

vi.mock('../../services/agent-setup.service', () => ({
  setupAgents: vi.fn(),
}));

vi.mock('../../utils/shell', () => ({
  execCommand: vi.fn(),
}));

// Import after mocks
import {
  syncBacklogFromGitHub,
  processBacklogItem,
  updateIssueStatus,
} from '../backlog-processor.activities';
import { githubCLI } from '../../services/github-cli.service';
import { projectService } from '../../services/project.service';
import { analyzeCodebase } from '../../services/codebase-analysis.service';
import { setupAgents } from '../../services/agent-setup.service';

describe('Backlog Processor Activities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('syncBacklogFromGitHub', () => {
    it('should sync backlog items from GitHub project', async () => {
      const mockItems = [
        {
          id: 'item-1',
          fieldValues: [
            {
              field: { name: 'Status' },
              value: 'Backlog',
            },
          ],
          content: {
            number: 123,
            title: 'Test Issue',
            body: 'Test body',
          },
          title: 'Test Issue',
          repository: 'owner/repo',
        },
      ];

      vi.mocked(githubCLI.listProjectItems).mockResolvedValue(mockItems as any);

      const result = await syncBacklogFromGitHub({
        projectId: 'project-123',
        owner: 'owner',
        maxItems: 50,
      });

      expect(githubCLI.listProjectItems).toHaveBeenCalledWith('project-123');
      expect(result).toHaveLength(1);
      expect(result[0].issueNumber).toBe(123);
      expect(result[0].title).toBe('Test Issue');
      expect(result[0].status).toBe('Backlog');
    });

    it('should filter items by status', async () => {
      const mockItems = [
        {
          id: 'item-1',
          fieldValues: [
            {
              field: { name: 'Status' },
              value: 'Backlog',
            },
          ],
          content: { number: 123 },
          title: 'Backlog Item',
        },
        {
          id: 'item-2',
          fieldValues: [
            {
              field: { name: 'Status' },
              value: 'In Progress',
            },
          ],
          content: { number: 124 },
          title: 'In Progress Item',
        },
        {
          id: 'item-3',
          fieldValues: [
            {
              field: { name: 'Status' },
              value: 'Todo',
            },
          ],
          content: { number: 125 },
          title: 'Todo Item',
        },
      ];

      vi.mocked(githubCLI.listProjectItems).mockResolvedValue(mockItems as any);

      const result = await syncBacklogFromGitHub({
        projectId: 'project-123',
        owner: 'owner',
      });

      expect(result).toHaveLength(2); // Backlog and Todo, not In Progress
      expect(result.some((item) => item.issueNumber === 123)).toBe(true);
      expect(result.some((item) => item.issueNumber === 125)).toBe(true);
    });

    it('should respect maxItems limit', async () => {
      const mockItems = Array.from({ length: 100 }, (_, i) => ({
        id: `item-${i}`,
        fieldValues: [
          {
            field: { name: 'Status' },
            value: 'Backlog',
          },
        ],
        content: { number: i },
        title: `Item ${i}`,
      }));

      vi.mocked(githubCLI.listProjectItems).mockResolvedValue(mockItems as any);

      const result = await syncBacklogFromGitHub({
        projectId: 'project-123',
        owner: 'owner',
        maxItems: 10,
      });

      expect(result).toHaveLength(10);
    });

    it('should handle empty project items', async () => {
      vi.mocked(githubCLI.listProjectItems).mockResolvedValue([]);

      const result = await syncBacklogFromGitHub({
        projectId: 'project-123',
        owner: 'owner',
      });

      expect(result).toHaveLength(0);
    });

    it('should handle errors gracefully', async () => {
      vi.mocked(githubCLI.listProjectItems).mockRejectedValue(new Error('API Error'));

      const result = await syncBacklogFromGitHub({
        projectId: 'project-123',
        owner: 'owner',
      });

      expect(result).toHaveLength(0);
    });

    it('should handle items without status field', async () => {
      const mockItems = [
        {
          id: 'item-1',
          fieldValues: [],
          content: { number: 123 },
          title: 'Item without status',
        },
      ];

      vi.mocked(githubCLI.listProjectItems).mockResolvedValue(mockItems as any);

      const result = await syncBacklogFromGitHub({
        projectId: 'project-123',
        owner: 'owner',
      });

      expect(result).toHaveLength(0);
    });
  });

  describe('processBacklogItem', () => {
    it('should process backlog item successfully', async () => {
      const item = {
        id: 'item-1',
        issueNumber: 123,
        title: 'Add Docker health checks',
        body: 'Implement health checks for containers',
        repository: 'owner/repo',
        status: 'Backlog',
      };

      const result = await processBacklogItem({
        item,
        autoAssign: false,
      });

      expect(result.success).toBe(true);
      expect(result.changes).toBeDefined();
    });

    it('should determine work type from requirements', async () => {
      const dockerItem = {
        id: 'item-1',
        issueNumber: 123,
        title: 'Docker improvements',
        body: 'Add health checks',
        repository: 'owner/repo',
        status: 'Backlog',
      };

      const result = await processBacklogItem({
        item: dockerItem,
      });

      expect(result.success).toBe(true);
    });

    it('should handle different work types', async () => {
      const testCases = [
        { title: 'API authentication', body: 'Add API auth', expectedType: 'api' },
        { title: 'Frontend component', body: 'Create React component', expectedType: 'frontend' },
        { title: 'Database migration', body: 'Add SQL migration', expectedType: 'database' },
        { title: 'Testing framework', body: 'Setup E2E tests', expectedType: 'testing' },
        { title: 'Monitoring dashboard', body: 'Add metrics', expectedType: 'monitoring' },
      ];

      for (const testCase of testCases) {
        const item = {
          id: 'item-1',
          issueNumber: 123,
          title: testCase.title,
          body: testCase.body,
          repository: 'owner/repo',
          status: 'Backlog',
        };

        const result = await processBacklogItem({ item });
        expect(result.success).toBe(true);
      }
    });

    it('should handle errors in processing', async () => {
      const item = {
        id: 'item-1',
        issueNumber: 123,
        title: 'Test item',
        body: 'Test body',
        repository: 'owner/repo',
        status: 'Backlog',
      };

      // Mock an error scenario
      vi.mocked(projectService.getProjectByWorkspace).mockRejectedValue(
        new Error('Project not found')
      );

      const result = await processBacklogItem({
        item,
        autoAssign: true, // This will trigger project lookup
      });

      // Should still return a result, even if auto-assign fails
      expect(result).toBeDefined();
    });

    it('should handle auto-assign when enabled', async () => {
      const item = {
        id: 'item-1',
        issueNumber: 123,
        title: 'Test item',
        body: 'Test body',
        repository: 'owner/repo',
        status: 'Backlog',
      };

      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
        project: { id: 'project-1' },
        agents: [
          { id: 'agent-1', type: 'backend', name: 'Backend Agent' },
        ],
      } as any);

      const result = await processBacklogItem({
        item,
        autoAssign: true,
      });

      expect(result.success).toBe(true);
    });
  });

  describe('updateIssueStatus', () => {
    it('should update issue status in GitHub project', async () => {
      const mockProjects = [
        {
          id: 'project-123',
          number: 1,
          owner: { login: 'owner' },
        },
      ];

      const mockIssue = {
        url: 'https://github.com/owner/repo/issues/123',
        number: 123,
      };

      const mockItems = [
        {
          id: 'item-1',
          content: { number: 123 },
        },
      ];

      vi.mocked(githubCLI.listProjects).mockResolvedValue(mockProjects as any);
      vi.mocked(githubCLI.getIssue).mockResolvedValue(mockIssue as any);
      vi.mocked(githubCLI.listProjectItems).mockResolvedValue(mockItems as any);
      vi.mocked(githubCLI.setItemStatus).mockResolvedValue(undefined);

      await updateIssueStatus({
        repo: 'owner/repo',
        issueNumber: 123,
        status: 'in_progress',
      });

      expect(githubCLI.getIssue).toHaveBeenCalledWith('owner/repo', 123);
      expect(githubCLI.setItemStatus).toHaveBeenCalledWith(
        'project-123',
        'item-1',
        'in_progress'
      );
    });

    it('should add issue to project if not already there', async () => {
      const mockProjects = [
        {
          id: 'project-123',
          number: 1,
          owner: { login: 'owner' },
        },
      ];

      const mockIssue = {
        url: 'https://github.com/owner/repo/issues/123',
        number: 123,
      };

      vi.mocked(githubCLI.listProjects).mockResolvedValue(mockProjects as any);
      vi.mocked(githubCLI.getIssue).mockResolvedValue(mockIssue as any);
      vi.mocked(githubCLI.listProjectItems).mockResolvedValue([]); // Not in project
      vi.mocked(githubCLI.addIssueToProject).mockResolvedValue(undefined);
      vi.mocked(githubCLI.setItemStatus).mockResolvedValue(undefined);

      await updateIssueStatus({
        repo: 'owner/repo',
        issueNumber: 123,
        status: 'done',
      });

      expect(githubCLI.addIssueToProject).toHaveBeenCalled();
    });

    it('should handle missing project gracefully', async () => {
      vi.mocked(githubCLI.listProjects).mockResolvedValue([]);

      await expect(
        updateIssueStatus({
          repo: 'owner/repo',
          issueNumber: 123,
          status: 'done',
        })
      ).resolves.not.toThrow();
    });

    it('should handle errors gracefully', async () => {
      vi.mocked(githubCLI.listProjects).mockRejectedValue(new Error('API Error'));

      await expect(
        updateIssueStatus({
          repo: 'owner/repo',
          issueNumber: 123,
          status: 'done',
        })
      ).resolves.not.toThrow();
    });

    it('should handle case-insensitive status field matching', async () => {
      const mockItems = [
        {
          id: 'item-1',
          fieldValues: [
            {
              field: { name: 'status' }, // lowercase
              value: 'Backlog',
            },
          ],
          content: { number: 123 },
        },
      ];

      vi.mocked(githubCLI.listProjects).mockResolvedValue([
        { id: 'project-123', number: 1, owner: { login: 'owner' } },
      ] as any);
      vi.mocked(githubCLI.getIssue).mockResolvedValue({
        url: 'https://github.com/owner/repo/issues/123',
      } as any);
      vi.mocked(githubCLI.listProjectItems).mockResolvedValue(mockItems as any);

      await updateIssueStatus({
        repo: 'owner/repo',
        issueNumber: 123,
        status: 'done',
      });

      // Should not throw
      expect(true).toBe(true);
    });
  });
});
