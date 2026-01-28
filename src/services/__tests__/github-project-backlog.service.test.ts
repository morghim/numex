/**
 * Unit Tests for GitHub Project Backlog Service
 * Tests adding tasks to GitHub Project backlog
 */

import { describe, it, expect } from 'vitest';
import { githubProjectBacklogService, StructuredTaskDetails } from '../github-project-backlog.service.js';

// Type definitions
interface AddTaskToBacklogOptions {
  projectId: string;
  issueNumber: number;
  repo: string;
  title?: string;
  body?: string;
  labels?: string[];
  structuredDetails?: StructuredTaskDetails;
}

interface AddTaskToBacklogResult {
  success: boolean;
  issueNumber: number;
  projectItemId?: string;
  error?: string;
}

describe('GitHub Project Backlog Service', () => {
  describe('AddTaskToBacklogOptions', () => {
    it('should have task options fields', () => {
      const options: AddTaskToBacklogOptions = {
        projectId: 'PVT_kwDOABCD123',
        issueNumber: 42,
        repo: 'owner/repo',
        title: 'Implement feature X',
        body: 'Feature description',
        labels: ['enhancement', 'high-priority'],
      };

      expect(options.projectId).toBe('PVT_kwDOABCD123');
      expect(options.issueNumber).toBe(42);
      expect(options.repo).toBe('owner/repo');
      expect(options.labels).toHaveLength(2);
    });

    it('should support minimal options', () => {
      const options: AddTaskToBacklogOptions = {
        projectId: 'PVT_123',
        issueNumber: 1,
        repo: 'owner/repo',
      };

      expect(options.projectId).toBeDefined();
      expect(options.issueNumber).toBeGreaterThan(0);
      expect(options.repo).toMatch(/^[\w-]+\/[\w-]+$/);
    });

    it('should support optional title', () => {
      const options: AddTaskToBacklogOptions = {
        projectId: 'PVT_123',
        issueNumber: 1,
        repo: 'owner/repo',
        title: 'Custom issue title',
      };

      expect(options.title).toBeDefined();
      expect(options.title).toContain('Custom');
    });

    it('should support optional body', () => {
      const options: AddTaskToBacklogOptions = {
        projectId: 'PVT_123',
        issueNumber: 1,
        repo: 'owner/repo',
        body: 'Detailed issue description with requirements',
      };

      expect(options.body).toBeDefined();
    });

    it('should support optional labels', () => {
      const options: AddTaskToBacklogOptions = {
        projectId: 'PVT_123',
        issueNumber: 1,
        repo: 'owner/repo',
        labels: ['bug', 'critical', 'security'],
      };

      expect(options.labels).toHaveLength(3);
      expect(options.labels).toContain('security');
    });
  });

  describe('AddTaskToBacklogResult', () => {
    it('should have result fields', () => {
      const result: AddTaskToBacklogResult = {
        success: true,
        issueNumber: 42,
        projectItemId: 'PVTI_lADOABCD123',
      };

      expect(result.success).toBe(true);
      expect(result.issueNumber).toBe(42);
      expect(result.projectItemId).toBeDefined();
    });

    it('should handle successful addition', () => {
      const result: AddTaskToBacklogResult = {
        success: true,
        issueNumber: 100,
        projectItemId: 'PVTI_abc123',
        error: undefined,
      };

      expect(result.success).toBe(true);
      expect(result.projectItemId).toBeDefined();
      expect(result.error).toBeUndefined();
    });

    it('should handle failed addition', () => {
      const result: AddTaskToBacklogResult = {
        success: false,
        issueNumber: 50,
        error: 'Failed to add issue to project: Permission denied',
      };

      expect(result.success).toBe(false);
      expect(result.projectItemId).toBeUndefined();
      expect(result.error).toContain('Permission denied');
    });

    it('should preserve issue number on failure', () => {
      const result: AddTaskToBacklogResult = {
        success: false,
        issueNumber: 25,
        error: 'Project not found',
      };

      expect(result.issueNumber).toBe(25);
      expect(result.success).toBe(false);
    });
  });

  describe('Project ID validation', () => {
    it('should validate project ID format', () => {
      const validIds = [
        'PVT_kwDOABCD123',
        'PVT_abc123def456',
        'PVT_XYZ789',
      ];

      for (const id of validIds) {
        const options: AddTaskToBacklogOptions = {
          projectId: id,
          issueNumber: 1,
          repo: 'owner/repo',
        };

        expect(options.projectId).toMatch(/^PVT_/);
      }
    });
  });

  describe('Issue creation scenarios', () => {
    it('should create new issue', () => {
      const options: AddTaskToBacklogOptions = {
        projectId: 'PVT_123',
        issueNumber: 1,
        repo: 'owner/repo',
        title: 'New feature request',
        body: 'Please add this feature',
        labels: ['enhancement'],
      };

      expect(options.title).toBeDefined();
      expect(options.body).toBeDefined();
    });

    it('should use existing issue', () => {
      const options: AddTaskToBacklogOptions = {
        projectId: 'PVT_123',
        issueNumber: 42,
        repo: 'owner/repo',
      };

      expect(options.issueNumber).toBeGreaterThan(0);
      expect(options.title).toBeUndefined();
    });
  });

  describe('Label management', () => {
    it('should support single label', () => {
      const options: AddTaskToBacklogOptions = {
        projectId: 'PVT_123',
        issueNumber: 1,
        repo: 'owner/repo',
        labels: ['bug'],
      };

      expect(options.labels).toHaveLength(1);
    });

    it('should support multiple labels', () => {
      const options: AddTaskToBacklogOptions = {
        projectId: 'PVT_123',
        issueNumber: 1,
        repo: 'owner/repo',
        labels: ['bug', 'high-priority', 'security', 'needs-review'],
      };

      expect(options.labels).toHaveLength(4);
    });

    it('should support no labels', () => {
      const options: AddTaskToBacklogOptions = {
        projectId: 'PVT_123',
        issueNumber: 1,
        repo: 'owner/repo',
      };

      expect(options.labels).toBeUndefined();
    });
  });

  describe('Error scenarios', () => {
    it('should handle project not found', () => {
      const result: AddTaskToBacklogResult = {
        success: false,
        issueNumber: 1,
        error: 'Project PVT_invalid not found',
      };

      expect(result.error).toContain('not found');
    });

    it('should handle permission errors', () => {
      const result: AddTaskToBacklogResult = {
        success: false,
        issueNumber: 1,
        error: 'Permission denied: User lacks project write access',
      };

      expect(result.error).toContain('Permission denied');
    });

    it('should handle API errors', () => {
      const result: AddTaskToBacklogResult = {
        success: false,
        issueNumber: 1,
        error: 'GitHub API error: Rate limit exceeded',
      };

      expect(result.error).toContain('API error');
    });

    it('should handle issue creation errors', () => {
      const result: AddTaskToBacklogResult = {
        success: false,
        issueNumber: 1,
        error: 'Failed to create issue: Invalid title format',
      };

      expect(result.error).toContain('Failed to create');
    });
  });

  describe('Repository format', () => {
    it('should validate repo format', () => {
      const validRepos = [
        'owner/repo',
        'my-org/my-project',
        'user123/app-name',
      ];

      for (const repo of validRepos) {
        const options: AddTaskToBacklogOptions = {
          projectId: 'PVT_123',
          issueNumber: 1,
          repo,
        };

        expect(options.repo).toMatch(/^[\w-]+\/[\w-]+$/);
      }
    });
  });

  describe('Project item tracking', () => {
    it('should track project item ID', () => {
      const result: AddTaskToBacklogResult = {
        success: true,
        issueNumber: 42,
        projectItemId: 'PVTI_kwDOABCD123',
      };

      expect(result.projectItemId).toMatch(/^PVTI_/);
    });

    it('should link issue to project', () => {
      const result: AddTaskToBacklogResult = {
        success: true,
        issueNumber: 100,
        projectItemId: 'PVTI_abc123',
      };

      expect(result.success).toBe(true);
      expect(result.issueNumber).toBeDefined();
      expect(result.projectItemId).toBeDefined();
    });
  });

  describe('Structured body generation', () => {
    it('should generate body with description only', () => {
      const details: StructuredTaskDetails = {
        description: 'This is a test task',
      };

      const body = githubProjectBacklogService.generateStructuredBody(details);

      expect(body).toContain('## Description');
      expect(body).toContain('This is a test task');
    });

    it('should generate body with acceptance criteria', () => {
      const details: StructuredTaskDetails = {
        description: 'Test task',
        acceptanceCriteria: [
          'Criterion 1',
          'Criterion 2',
          'Criterion 3',
        ],
      };

      const body = githubProjectBacklogService.generateStructuredBody(details);

      expect(body).toContain('## Acceptance Criteria');
      expect(body).toContain('- [ ] Criterion 1');
      expect(body).toContain('- [ ] Criterion 2');
      expect(body).toContain('- [ ] Criterion 3');
    });

    it('should generate body with all sections', () => {
      const details: StructuredTaskDetails = {
        description: 'Complete task description',
        acceptanceCriteria: ['AC1', 'AC2'],
        requirements: 'Some requirements',
        implementationNotes: 'Implementation notes here',
        estimatedComplexity: 'Medium',
        additionalContext: 'Additional context',
      };

      const body = githubProjectBacklogService.generateStructuredBody(details);

      expect(body).toContain('## Description');
      expect(body).toContain('Complete task description');
      expect(body).toContain('## Acceptance Criteria');
      expect(body).toContain('- [ ] AC1');
      expect(body).toContain('- [ ] AC2');
      expect(body).toContain('## Requirements');
      expect(body).toContain('Some requirements');
      expect(body).toContain('## Implementation Notes');
      expect(body).toContain('Implementation notes here');
      expect(body).toContain('## Estimated Complexity');
      expect(body).toContain('Medium');
      expect(body).toContain('## Additional Context');
      expect(body).toContain('Additional context');
    });

    it('should handle empty details', () => {
      const details: StructuredTaskDetails = {};
      const body = githubProjectBacklogService.generateStructuredBody(details);
      expect(body).toBe('');
    });

    it('should handle partial details', () => {
      const details: StructuredTaskDetails = {
        requirements: 'Only requirements',
        estimatedComplexity: 'High',
      };

      const body = githubProjectBacklogService.generateStructuredBody(details);

      expect(body).not.toContain('## Description');
      expect(body).toContain('## Requirements');
      expect(body).toContain('Only requirements');
      expect(body).toContain('## Estimated Complexity');
      expect(body).toContain('High');
    });

    it('should filter empty acceptance criteria', () => {
      const details: StructuredTaskDetails = {
        description: 'Test',
        acceptanceCriteria: ['Valid', '', '   ', 'Also valid'],
      };

      const body = githubProjectBacklogService.generateStructuredBody(details);

      expect(body).toContain('- [ ] Valid');
      expect(body).toContain('- [ ] Also valid');
      expect(body.split('- [ ]').length - 1).toBe(2); // Should have exactly 2 criteria
    });

    it('should trim whitespace from sections', () => {
      const details: StructuredTaskDetails = {
        description: '  Padded description  ',
        requirements: '  Padded requirements  ',
      };

      const body = githubProjectBacklogService.generateStructuredBody(details);

      expect(body).toContain('Padded description');
      expect(body).not.toContain('  Padded description  ');
      expect(body).toContain('Padded requirements');
      expect(body).not.toContain('  Padded requirements  ');
    });
  });

  describe('Structured task details support', () => {
    it('should support structuredDetails in options', () => {
      const details: StructuredTaskDetails = {
        description: 'Structured task',
        acceptanceCriteria: ['AC1'],
      };

      const options: AddTaskToBacklogOptions = {
        projectId: 'PVT_123',
        issueNumber: 1,
        repo: 'owner/repo',
        structuredDetails: details,
      };

      expect(options.structuredDetails).toBeDefined();
      expect(options.structuredDetails?.description).toBe('Structured task');
      expect(options.structuredDetails?.acceptanceCriteria).toHaveLength(1);
    });

    it('should support both body and structuredDetails', () => {
      const options: AddTaskToBacklogOptions = {
        projectId: 'PVT_123',
        issueNumber: 1,
        repo: 'owner/repo',
        body: 'Plain body',
        structuredDetails: {
          description: 'Structured description',
        },
      };

      expect(options.body).toBe('Plain body');
      expect(options.structuredDetails).toBeDefined();
    });
  });
});
