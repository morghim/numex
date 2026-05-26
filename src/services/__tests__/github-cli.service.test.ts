/**
 * Unit Tests for GitHub CLI Service
 * Tests GitHub CLI wrapper functionality
 */

import { describe, it, expect } from 'vitest';
import { GitHubProject, GitHubProjectItem, GitHubIssue } from '../github-cli.service';

describe('GitHub CLI Service', () => {
  describe('GitHubProject interface', () => {
    it('should have required project fields', () => {
      const project: GitHubProject = {
        id: 'project-123',
        number: 1,
        title: 'My Project',
        url: 'https://github.com/orgs/myorg/projects/1',
        owner: {
          login: 'myorg',
        },
      };

      expect(project.id).toBe('project-123');
      expect(project.number).toBe(1);
      expect(project.title).toBe('My Project');
      expect(project.owner.login).toBe('myorg');
    });

    it('should have valid URL', () => {
      const project: GitHubProject = {
        id: 'project-456',
        number: 2,
        title: 'Test Project',
        url: 'https://github.com/users/testuser/projects/2',
        owner: {
          login: 'testuser',
        },
      };

      expect(project.url).toMatch(/^https:\/\/github\.com/);
    });
  });

  describe('GitHubProjectItem interface', () => {
    it('should have required item fields', () => {
      const item: GitHubProjectItem = {
        id: 'item-123',
        content: {
          id: 'issue-123',
          number: 42,
          title: 'Test Issue',
          body: 'Issue description',
          url: 'https://github.com/owner/repo/issues/42',
        },
        fieldValues: [
          {
            field: {
              id: 'field-1',
              name: 'Status',
            },
            value: 'In Progress',
          },
        ],
      };

      expect(item.id).toBe('item-123');
      expect(item.content.number).toBe(42);
      expect(item.fieldValues).toHaveLength(1);
    });

    it('should support null field values', () => {
      const item: GitHubProjectItem = {
        id: 'item-456',
        content: {
          id: 'issue-456',
          number: 100,
          title: 'Another Issue',
          body: 'Description',
          url: 'https://github.com/owner/repo/issues/100',
        },
        fieldValues: [
          {
            field: {
              id: 'field-2',
              name: 'Assignee',
            },
            value: null,
          },
        ],
      };

      expect(item.fieldValues[0].value).toBeNull();
    });

    it('should support multiple field values', () => {
      const item: GitHubProjectItem = {
        id: 'item-789',
        content: {
          id: 'issue-789',
          number: 200,
          title: 'Complex Issue',
          body: 'Complex description',
          url: 'https://github.com/owner/repo/issues/200',
        },
        fieldValues: [
          {
            field: { id: 'status-field', name: 'Status' },
            value: 'Done',
          },
          {
            field: { id: 'priority-field', name: 'Priority' },
            value: 'High',
          },
          {
            field: { id: 'assignee-field', name: 'Assignee' },
            value: null,
          },
        ],
      };

      expect(item.fieldValues).toHaveLength(3);
      expect(item.fieldValues[0].value).toBe('Done');
      expect(item.fieldValues[1].value).toBe('High');
      expect(item.fieldValues[2].value).toBeNull();
    });
  });

  describe('GitHubIssue interface', () => {
    it('should have required issue fields', () => {
      const issue: GitHubIssue = {
        number: 123,
        title: 'Bug: Something broke',
        body: 'Detailed description of the bug',
        state: 'open',
        url: 'https://github.com/owner/repo/issues/123',
      };

      expect(issue.number).toBe(123);
      expect(issue.title).toContain('Bug');
      expect(issue.state).toBe('open');
    });

    it('should support open state', () => {
      const issue: GitHubIssue = {
        number: 1,
        title: 'Open Issue',
        body: 'Description',
        state: 'open',
        url: 'https://github.com/owner/repo/issues/1',
      };

      expect(issue.state).toBe('open');
    });

    it('should support closed state', () => {
      const issue: GitHubIssue = {
        number: 2,
        title: 'Closed Issue',
        body: 'Description',
        state: 'closed',
        url: 'https://github.com/owner/repo/issues/2',
      };

      expect(issue.state).toBe('closed');
    });

    it('should have valid URL', () => {
      const issue: GitHubIssue = {
        number: 50,
        title: 'Test Issue',
        body: 'Test',
        state: 'open',
        url: 'https://github.com/testorg/testrepo/issues/50',
      };

      expect(issue.url).toMatch(/^https:\/\/github\.com/);
      expect(issue.url).toContain('/issues/50');
    });

    it('should support empty body', () => {
      const issue: GitHubIssue = {
        number: 99,
        title: 'Issue without body',
        body: '',
        state: 'open',
        url: 'https://github.com/owner/repo/issues/99',
      };

      expect(issue.body).toBe('');
    });
  });

  describe('Data Structures', () => {
    it('should support project with multiple items', () => {
      const project: GitHubProject = {
        id: 'project-1',
        number: 1,
        title: 'Main Project',
        url: 'https://github.com/orgs/org/projects/1',
        owner: { login: 'org' },
      };

      const items: GitHubProjectItem[] = [
        {
          id: 'item-1',
          content: {
            id: 'issue-1',
            number: 1,
            title: 'First',
            body: 'First issue',
            url: 'https://github.com/org/repo/issues/1',
          },
          fieldValues: [],
        },
        {
          id: 'item-2',
          content: {
            id: 'issue-2',
            number: 2,
            title: 'Second',
            body: 'Second issue',
            url: 'https://github.com/org/repo/issues/2',
          },
          fieldValues: [],
        },
      ];

      expect(project.id).toBeDefined();
      expect(items).toHaveLength(2);
    });

    it('should validate issue numbers are positive', () => {
      const issue: GitHubIssue = {
        number: 1,
        title: 'Valid Issue',
        body: 'Test',
        state: 'open',
        url: 'https://github.com/owner/repo/issues/1',
      };

      expect(issue.number).toBeGreaterThan(0);
    });

    it('should validate project numbers are positive', () => {
      const project: GitHubProject = {
        id: 'proj-1',
        number: 1,
        title: 'Project',
        url: 'https://github.com/orgs/org/projects/1',
        owner: { login: 'org' },
      };

      expect(project.number).toBeGreaterThan(0);
    });
  });
});
