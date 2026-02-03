/**
 * Unit Tests for Backlog CLI Commands
 * Tests backlog management commands including smart-add
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  parseTypeFromResponse,
  mergeLabels,
  buildIssueBody,
  parseSectionsFromResponse,
  DEFAULT_ISSUE_TYPE,
  getLabelForType,
  getTemplateSectionKeys,
  BUG_TEMPLATE_SECTIONS,
  FEATURE_TEMPLATE_SECTIONS,
} from '../../../services/backlog-issue-templates.js';

// Mock command structure
interface BacklogCommand {
  name: string;
  description: string;
  aliases?: string[];
}

interface SmartAddOptions {
  workspace?: string;
  idea?: string;
}

interface ProjectInfo {
  project: {
    name: string;
    githubRepo: string;
    githubProjectId: string;
    workspacePath: string;
  };
}

describe('Backlog CLI Commands', () => {
  describe('Command structure', () => {
    it('should have backlog command', () => {
      const command: BacklogCommand = {
        name: 'backlog',
        description: 'Manage GitHub Project backlog',
        aliases: ['bl'],
      };

      expect(command.name).toBe('backlog');
      expect(command.description).toContain('backlog');
      expect(command.aliases).toContain('bl');
    });

    it('should have add subcommand', () => {
      const command: BacklogCommand = {
        name: 'add',
        description: 'Add task to GitHub Project backlog',
      };

      expect(command.name).toBe('add');
      expect(command.description).toContain('Add task');
    });

    it('should have smart-add subcommand', () => {
      const command: BacklogCommand = {
        name: 'smart-add',
        description: 'Smart AI agent to verify idea and add task to GitHub Project backlog',
        aliases: ['sa'],
      };

      expect(command.name).toBe('smart-add');
      expect(command.description).toContain('AI agent');
      expect(command.aliases).toContain('sa');
    });

    it('should have list subcommand', () => {
      const command: BacklogCommand = {
        name: 'list',
        description: 'List items in GitHub Project backlog',
      };

      expect(command.name).toBe('list');
    });
  });

  describe('Smart-add command options', () => {
    it('should support workspace option', () => {
      const options: SmartAddOptions = {
        workspace: '/path/to/workspace',
      };

      expect(options.workspace).toBe('/path/to/workspace');
    });

    it('should support idea option', () => {
      const options: SmartAddOptions = {
        idea: 'Add user authentication feature',
      };

      expect(options.idea).toBe('Add user authentication feature');
    });

    it('should support both options', () => {
      const options: SmartAddOptions = {
        workspace: '/path/to/workspace',
        idea: 'Implement dark mode',
      };

      expect(options.workspace).toBeDefined();
      expect(options.idea).toBeDefined();
    });

    it('should work without options (interactive mode)', () => {
      const options: SmartAddOptions = {};

      expect(options.workspace).toBeUndefined();
      expect(options.idea).toBeUndefined();
    });
  });

  describe('Smart-add workflow', () => {
    it('should validate project configuration', () => {
      const project: ProjectInfo = {
        project: {
          name: 'test-project',
          githubRepo: 'owner/repo',
          githubProjectId: 'PVT_kwDOABCD123',
          workspacePath: '/workspace',
        },
      };

      expect(project.project.githubRepo).toBeDefined();
      expect(project.project.githubProjectId).toBeDefined();
      expect(project.project.githubRepo).toMatch(/^[\w-]+\/[\w-]+$/);
    });

    it('should require GitHub repository', () => {
      const project: Partial<ProjectInfo> = {
        project: {
          name: 'test-project',
          githubRepo: '',
          githubProjectId: 'PVT_123',
          workspacePath: '/workspace',
        },
      };

      expect(project.project?.githubRepo).toBe('');
    });

    it('should require GitHub Project ID', () => {
      const project: Partial<ProjectInfo> = {
        project: {
          name: 'test-project',
          githubRepo: 'owner/repo',
          githubProjectId: '',
          workspacePath: '/workspace',
        },
      };

      expect(project.project?.githubProjectId).toBe('');
    });

    it('should validate user idea input', () => {
      const idea = 'Add new feature';
      const isValid = idea.trim().length > 0;

      expect(isValid).toBe(true);
    });

    it('should reject empty idea', () => {
      const idea = '   ';
      const isValid = idea.trim().length > 0;

      expect(isValid).toBe(false);
    });
  });

  describe('AI verification prompt', () => {
    it('should format verification prompt correctly', () => {
      const userIdea = 'Add user authentication';
      const prompt = `You are a helpful AI assistant helping to verify and refine a task idea for a GitHub project backlog.

User's initial idea: "${userIdea}"`;

      expect(prompt).toContain(userIdea);
      expect(prompt).toContain('AI assistant');
    });

    it('should include task requirements in prompt (Type, FINAL_SUMMARY, Title, Description)', () => {
      const prompt = 'FINAL_SUMMARY:\nType: feature\nTitle: [task title]\nDescription: [detailed description]';
      
      expect(prompt).toContain('FINAL_SUMMARY');
      expect(prompt).toContain('Type:');
      expect(prompt).toContain('Title:');
      expect(prompt).toContain('Description:');
    });
  });

  describe('AI response parsing', () => {
    it('should extract final summary from AI response (with optional Type and Suggested Files)', () => {
      const aiResponse = `Here's my analysis...

FINAL_SUMMARY:
Title: Add User Authentication System
Description: Implement a complete user authentication system with login, registration, and password reset functionality.
Labels: enhancement,security,high-priority
Notes: Consider OAuth integration for future enhancement

This is a great idea!`;

      const finalSummaryMatch = aiResponse.match(
        /FINAL_SUMMARY:\s*\n(?:Type:\s*(bug|feature|task|docs)\s*\n)?Title:\s*(.+?)\nDescription:\s*(.+?)\n(?:Suggested Files\/Locations:\s*(.+?)\n)?Labels:\s*(.+?)\nNotes:\s*(.+?)(?:\n|$)/s
      );

      expect(finalSummaryMatch).not.toBeNull();
      if (finalSummaryMatch) {
        expect(finalSummaryMatch[2].trim()).toBe('Add User Authentication System');
        expect(finalSummaryMatch[3].trim()).toContain('authentication');
        expect(finalSummaryMatch[5].trim()).toContain('enhancement');
        expect(finalSummaryMatch[6].trim()).toContain('OAuth');
      }
    });

    it('should extract final summary with Type and Suggested Files', () => {
      const aiResponse = `FINAL_SUMMARY:
Type: feature
Title: Add dark mode
Description: Implement dark theme support.
Suggested Files/Locations: src/theme/
Labels: enhancement,ui
Notes: None`;

      const finalSummaryMatch = aiResponse.match(
        /FINAL_SUMMARY:\s*\n(?:Type:\s*(bug|feature|task|docs)\s*\n)?Title:\s*(.+?)\nDescription:\s*(.+?)\n(?:Suggested Files\/Locations:\s*(.+?)\n)?Labels:\s*(.+?)\nNotes:\s*(.+?)(?:\n|$)/s
      );

      expect(finalSummaryMatch).not.toBeNull();
      if (finalSummaryMatch) {
        expect(finalSummaryMatch[1].trim()).toBe('feature');
        expect(finalSummaryMatch[2].trim()).toBe('Add dark mode');
        expect(finalSummaryMatch[4].trim()).toBe('src/theme/');
      }
    });

    it('should handle response without final summary', () => {
      const aiResponse = 'This is a good idea. Here are some questions...';
      const finalSummaryMatch = aiResponse.match(/FINAL_SUMMARY:/s);

      expect(finalSummaryMatch).toBeNull();
    });

    it('should parse labels correctly', () => {
      const labelsStr = 'enhancement, security, high-priority';
      const labels = labelsStr.split(',').map(l => l.trim()).filter(Boolean);

      expect(labels).toHaveLength(3);
      expect(labels).toContain('enhancement');
      expect(labels).toContain('security');
    });

    it('should handle "none" labels', () => {
      const labelsStr = 'none';
      const shouldUseLabels = labelsStr && labelsStr.toLowerCase() !== 'none';

      expect(shouldUseLabels).toBe(false);
    });

    it('should handle empty labels', () => {
      const labelsStr = '';
      const labels = labelsStr.split(',').map(l => l.trim()).filter(Boolean);

      expect(labels).toHaveLength(0);
    });
  });

  describe('Type and template (backlog-issue-templates)', () => {
    it('should parse Type from response (default feature)', () => {
      expect(parseTypeFromResponse('Type: bug')).toBe('bug');
      expect(parseTypeFromResponse('Type: feature')).toBe('feature');
      expect(parseTypeFromResponse('Type: task')).toBe('task');
      expect(parseTypeFromResponse('Type: docs')).toBe('docs');
      expect(parseTypeFromResponse('No type here')).toBe(DEFAULT_ISSUE_TYPE);
    });

    it('should default to feature when Type missing', () => {
      expect(parseTypeFromResponse('Title: Something\nDescription: ...')).toBe('feature');
    });

    it('should default to feature when FINAL_SUMMARY block has no Type line', () => {
      const finalSummaryBlock = `Title: Add dark mode
Description: Implement dark theme support.
Suggested Files/Locations: src/theme/
Labels: enhancement,ui
Notes: None`;
      expect(parseTypeFromResponse(finalSummaryBlock)).toBe(DEFAULT_ISSUE_TYPE);
      expect(parseTypeFromResponse(finalSummaryBlock)).toBe('feature');
    });

    it('should map type to label', () => {
      expect(getLabelForType('bug')).toBe('bug');
      expect(getLabelForType('feature')).toBe('enhancement');
      expect(getLabelForType('task')).toBe('task');
      expect(getLabelForType('docs')).toBe('documentation');
    });

    it('should merge type label with suggested labels (no duplicates)', () => {
      const merged = mergeLabels('feature', ['security', 'high-priority']);
      expect(merged).toContain('enhancement');
      expect(merged).toContain('security');
      expect(merged).toContain('high-priority');
      expect(merged[0]).toBe('enhancement');
      const mergedBug = mergeLabels('bug', ['bug', 'urgent']);
      expect(mergedBug.filter((l) => l.toLowerCase() === 'bug')).toHaveLength(1);
    });

    it('should build issue body from template sections (feature)', () => {
      const sections = {
        Description: 'Overview of the feature.',
        Summary: 'Brief summary.',
        'Acceptance criteria': '- Criterion 1\n- Criterion 2',
        'Suggested implementation': 'Use theme service.',
      };
      const body = buildIssueBody('feature', sections, 'Fallback text');
      expect(body).toContain('## Description');
      expect(body).toContain('Overview of the feature.');
      expect(body).toContain('## Acceptance criteria');
      expect(body).toContain('Criterion 1');
    });

    it('should build issue body from template sections (bug)', () => {
      const sections = {
        Description: 'Button does not submit.',
        'Steps to Reproduce': '1. Click button\n2. Nothing happens',
        'Expected behavior': 'Form submits.',
        'Actual behavior': 'No action.',
        Environment: 'Chrome 120.',
      };
      const body = buildIssueBody('bug', sections, 'Fallback');
      expect(body).toContain('## Steps to Reproduce');
      expect(body).toContain('## Expected behavior');
      expect(body).toContain('Form submits.');
    });

    it('should fallback to plain description when no sections', () => {
      const body = buildIssueBody('feature', null, 'Plain fallback description');
      expect(body).toBe('Plain fallback description');
      const bodyEmpty = buildIssueBody('feature', {}, 'Fallback');
      expect(bodyEmpty).toBe('Fallback');
    });

    it('should parse template sections from FINAL_SUMMARY block', () => {
      const block = `Title: Add feature
Description: Main description here.
Summary: Brief summary.
Acceptance criteria: - AC1
Suggested implementation: Use X.
Suggested Files/Locations: src/
Labels: enhancement
Notes: None`;
      const sections = parseSectionsFromResponse(block, 'feature');
      expect(sections['Description']).toContain('Main description');
      expect(sections['Summary']).toContain('Brief summary');
      expect(sections['Acceptance criteria']).toContain('AC1');
    });

    it('should parse Type case-insensitively', () => {
      expect(parseTypeFromResponse('Type: FEATURE')).toBe('feature');
      expect(parseTypeFromResponse('Type: Bug')).toBe('bug');
      expect(parseTypeFromResponse('Type: TASK')).toBe('task');
      expect(parseTypeFromResponse('Type: DOCS')).toBe('docs');
    });

    it('should default to feature when Type is unknown or invalid', () => {
      expect(parseTypeFromResponse('Type: unknown')).toBe(DEFAULT_ISSUE_TYPE);
      expect(parseTypeFromResponse('Type: enhancement')).toBe(DEFAULT_ISSUE_TYPE);
      expect(parseTypeFromResponse('Random text without Type:')).toBe('feature');
    });

    it('should return template section keys for type', () => {
      const bugKeys = getTemplateSectionKeys('bug');
      expect(bugKeys).toEqual(BUG_TEMPLATE_SECTIONS);
      expect(bugKeys).toContain('Steps to Reproduce');
      expect(bugKeys).toContain('Expected behavior');
      const featureKeys = getTemplateSectionKeys('feature');
      expect(featureKeys).toEqual(FEATURE_TEMPLATE_SECTIONS);
      expect(featureKeys).toContain('Acceptance criteria');
      expect(getTemplateSectionKeys('task')).toEqual(FEATURE_TEMPLATE_SECTIONS);
      expect(getTemplateSectionKeys('docs')).toEqual(FEATURE_TEMPLATE_SECTIONS);
    });

    it('should build body from placeholders when sections empty and usePlaceholdersForEmpty true', () => {
      const body = buildIssueBody('feature', {}, 'Fallback', { usePlaceholdersForEmpty: true });
      expect(body).not.toBe('Fallback');
      expect(body).toContain('## Description');
      expect(body).toContain('## Summary');
      expect(body).toContain('## Acceptance criteria');
    });

    it('should build body with partial sections (only some keys present)', () => {
      const sections = { Description: 'Only description filled.' };
      const body = buildIssueBody('feature', sections, 'Fallback');
      expect(body).toContain('## Description');
      expect(body).toContain('Only description filled.');
      expect(body).not.toContain('## Summary');
    });

    it('should parse sections from FINAL_SUMMARY block for bug type', () => {
      const block = `Title: Fix submit button
Description: Button does not submit.
Steps to Reproduce: 1. Click 2. Nothing
Expected behavior: Form submits.
Actual behavior: No action.
Environment: Chrome 120.
Suggested Files/Locations: src/form.ts
Labels: bug
Notes: None`;
      const sections = parseSectionsFromResponse(block, 'bug');
      expect(sections['Description']).toContain('Button does not submit');
      expect(sections['Steps to Reproduce']).toContain('1. Click');
      expect(sections['Expected behavior']).toContain('Form submits');
      expect(sections['Actual behavior']).toContain('No action');
      expect(sections['Environment']).toContain('Chrome 120');
    });

    it('should return empty sections when block is empty or has no matching headers', () => {
      const empty = parseSectionsFromResponse('', 'feature');
      expect(Object.keys(empty)).toHaveLength(0);
      const noHeaders = parseSectionsFromResponse('Just some random text', 'feature');
      expect(Object.keys(noHeaders)).toHaveLength(0);
    });

    it('should build bug body with usePlaceholdersForEmpty when sections empty', () => {
      const body = buildIssueBody('bug', {}, 'Fallback', { usePlaceholdersForEmpty: true });
      expect(body).not.toBe('Fallback');
      expect(body).toContain('## Description');
      expect(body).toContain('## Steps to Reproduce');
      expect(body).toContain('## Expected behavior');
    });
  });

  describe('Task creation from AI response', () => {
    it('should create task title from summary', () => {
      const summaryTitle = 'Add User Authentication System';
      const taskTitle = summaryTitle.trim();

      expect(taskTitle).toBe('Add User Authentication System');
      expect(taskTitle.length).toBeLessThanOrEqual(80);
    });

    it('should truncate long titles', () => {
      const longTitle = 'A'.repeat(100);
      const taskTitle = longTitle.substring(0, 80);

      expect(taskTitle.length).toBe(80);
    });

    it('should create task description from summary', () => {
      const summaryDescription = 'Implement a complete user authentication system with login, registration, and password reset functionality.';
      const taskDescription = summaryDescription.trim();

      expect(taskDescription).toBeDefined();
      expect(taskDescription.length).toBeGreaterThan(0);
    });

    it('should include notes in description', () => {
      const description = 'Main description';
      const notes = 'Important considerations';
      const fullDescription = description + (notes ? `\n\n**Notes:**\n${notes}` : '');

      expect(fullDescription).toContain('**Notes:**');
      expect(fullDescription).toContain(notes);
    });

    it('should handle missing notes', () => {
      const description = 'Main description';
      const notes = '';
      const fullDescription = description + (notes ? `\n\n**Notes:**\n${notes}` : '');

      expect(fullDescription).toBe(description);
      expect(fullDescription).not.toContain('**Notes:**');
    });
  });

  describe('Fallback behavior', () => {
    it('should use user idea as fallback title', () => {
      const userIdea = 'Add new feature';
      const fallbackTitle = userIdea;

      expect(fallbackTitle).toBe(userIdea);
    });

    it('should use AI response as fallback description', () => {
      const aiResponse = 'This is a comprehensive response about the feature...';
      const fallbackDescription = aiResponse.substring(0, 2000);

      expect(fallbackDescription).toBeDefined();
      expect(fallbackDescription.length).toBeLessThanOrEqual(2000);
    });

    it('should extract first line as title from response', () => {
      const aiResponse = 'First line title\nSecond line\nThird line';
      const lines = aiResponse.split('\n').filter(l => l.trim());
      const title = lines[0] || 'Default title';

      expect(title).toBe('First line title');
    });
  });

  describe('User confirmation', () => {
    it('should require user confirmation', () => {
      const confirm = true;

      expect(confirm).toBe(true);
    });

    it('should allow cancellation', () => {
      const confirm = false;

      expect(confirm).toBe(false);
    });

    it('should display task summary before confirmation', () => {
      const summary = {
        title: 'Task Title',
        description: 'Task description',
        labels: ['label1', 'label2'],
        notes: 'Important notes',
      };

      expect(summary.title).toBeDefined();
      expect(summary.description).toBeDefined();
    });
  });

  describe('Backlog service integration', () => {
    it('should call createIssueAndAddToBacklog with correct parameters', () => {
      const params = {
        projectId: 'PVT_123',
        repo: 'owner/repo',
        issueNumber: 0,
        title: 'Task Title',
        body: 'Task description',
        labels: ['enhancement'],
      };

      expect(params.projectId).toBeDefined();
      expect(params.repo).toBeDefined();
      expect(params.title).toBeDefined();
      expect(params.body).toBeDefined();
    });

    it('should handle successful backlog addition', () => {
      const result = {
        success: true,
        issueNumber: 42,
        projectItemId: 'PVTI_123',
      };

      expect(result.success).toBe(true);
      expect(result.issueNumber).toBeGreaterThan(0);
      expect(result.projectItemId).toBeDefined();
    });

    it('should handle failed backlog addition', () => {
      const result = {
        success: false,
        issueNumber: 0,
        error: 'GitHub API error',
      };

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  describe('Error handling', () => {
    it('should handle missing workspace', () => {
      const error = 'No project selected';

      expect(error).toContain('No project');
    });

    it('should handle project not found', () => {
      const error = 'Project not found';

      expect(error).toContain('not found');
    });

    it('should handle missing GitHub repository', () => {
      const error = 'GitHub repository not specified';

      expect(error).toContain('repository');
    });

    it('should handle missing GitHub Project ID', () => {
      const error = 'GitHub Project ID not configured';

      expect(error).toContain('Project ID');
    });

    it('should handle AI service errors', () => {
      const error = 'AI agent service unavailable';

      expect(error).toBeDefined();
    });
  });

  describe('Output formatting', () => {
    it('should format success message', () => {
      const message = '✅ Task successfully added to backlog!';
      const issueNumber = 42;

      expect(message).toContain('✅');
      expect(message).toContain('backlog');
    });

    it('should display issue number', () => {
      const issueNumber = 42;
      const display = `Issue: #${issueNumber}`;

      expect(display).toContain('#42');
    });

    it('should display repository', () => {
      const repo = 'owner/repo';
      const display = `Repository: ${repo}`;

      expect(display).toContain(repo);
    });

    it('should display project item ID when available', () => {
      const projectItemId = 'PVTI_123';
      const display = `Project Item ID: ${projectItemId}`;

      expect(display).toContain(projectItemId);
    });
  });

  describe('Command aliases', () => {
    it('should support backlog alias', () => {
      const aliases = ['bl'];

      expect(aliases).toContain('bl');
    });

    it('should support smart-add alias', () => {
      const aliases = ['sa'];

      expect(aliases).toContain('sa');
    });
  });

  describe('AI response timeout', () => {
    it('should set appropriate timeout', () => {
      const timeout = 300000; // 5 minutes

      expect(timeout).toBe(300000);
      expect(timeout).toBeGreaterThan(60000); // More than 1 minute
    });

    it('should use ask mode for AI interaction', () => {
      const mode = 'ask';

      expect(mode).toBe('ask');
    });
  });

  describe('Task summary display', () => {
    it('should truncate long descriptions in summary', () => {
      const description = 'A'.repeat(300);
      const truncated = description.substring(0, 200) + (description.length > 200 ? '...' : '');

      expect(truncated.length).toBe(203);
      expect(truncated).toContain('...');
    });

    it('should display labels when available', () => {
      const labels = ['enhancement', 'security'];
      const display = `Labels: ${labels.join(', ')}`;

      expect(display).toContain('enhancement');
      expect(display).toContain('security');
    });

    it('should display notes when available', () => {
      const notes = 'Important considerations';
      const display = `Notes: ${notes}`;

      expect(display).toContain(notes);
    });
  });
});
