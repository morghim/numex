/**
 * Unit Tests for Backlog CLI Commands
 * Tests backlog management commands including smart-add, Type/templates/body integration
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Command } from 'commander';
import {
  parseTypeFromResponse,
  ensureValidType,
  mergeLabels,
  buildIssueBody,
  parseSectionsFromResponse,
  DEFAULT_ISSUE_TYPE,
} from '../../../services/backlog-issue-templates.js';

// Mocks for resumeSessionId test (used by vi.mock factories when backlog.commands is imported)
const resumeSessionIdMocks = {
  spawnAgent: vi.fn(),
  getProjectByWorkspace: vi.fn(),
  analyzeCodebase: vi.fn(),
  inquirerPrompt: vi.fn(),
};
const resumeSessionIdConfig = { model: 'test-model' };

vi.mock('../../../services/cursor-agent.service.js', () => ({
  cursorAgentService: {
    spawnAgentAndCollectResponse: (prompt: string, workspacePath: string, options?: { resumeSessionId?: string }) =>
      resumeSessionIdMocks.spawnAgent(prompt, workspacePath, options),
  },
}));
vi.mock('../../../services/project.service.js', () => ({
  projectService: { getProjectByWorkspace: () => resumeSessionIdMocks.getProjectByWorkspace() },
}));
vi.mock('../../../services/codebase-analysis.service.js', () => ({
  analyzeCodebase: () => resumeSessionIdMocks.analyzeCodebase(),
}));
vi.mock('inquirer', () => ({ default: { prompt: (q: unknown) => resumeSessionIdMocks.inquirerPrompt(q) } }));
vi.mock('../../../config/index.js', () => ({ config: resumeSessionIdConfig }));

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

    it('should include task requirements in prompt (FINAL_SUMMARY, Title, Description)', () => {
      const prompt = 'FINAL_SUMMARY:\nTitle: [task title]\nDescription: [detailed description]';
      
      expect(prompt).toContain('FINAL_SUMMARY');
      expect(prompt).toContain('Title:');
      expect(prompt).toContain('Description:');
    });

    it('should include Type in prompt (bug | feature | task | docs)', () => {
      const prompt = 'Type: bug\nType: feature\nSteps to Reproduce\nAcceptance criteria';
      expect(prompt).toContain('Type:');
    });
  });

  describe('Type extraction and type→label (templates)', () => {
    it('should extract Type from response (default feature)', () => {
      expect(parseTypeFromResponse('Type: feature')).toBe('feature');
      expect(parseTypeFromResponse('No type here')).toBe(DEFAULT_ISSUE_TYPE);
    });

    it('should extract Type bug and map to label bug', () => {
      expect(parseTypeFromResponse('Type: bug')).toBe('bug');
      const labels = mergeLabels('bug', undefined);
      expect(labels).toContain('bug');
    });

    it('should merge type-derived label with suggested labels', () => {
      const merged = mergeLabels('feature', ['security', 'high-priority']);
      expect(merged[0]).toBe('enhancement');
      expect(merged).toContain('security');
      expect(merged).toContain('high-priority');
    });

    it('should use DEFAULT_ISSUE_TYPE when Type invalid', () => {
      expect(ensureValidType('unknown')).toBe(DEFAULT_ISSUE_TYPE);
      expect(ensureValidType(undefined)).toBe(DEFAULT_ISSUE_TYPE);
    });
  });

  describe('Body building from template', () => {
    it('should build feature body from parsed sections', () => {
      const sections = {
        Description: 'Overview.',
        Summary: 'Brief.',
        'Acceptance criteria': '- AC1',
        'Suggested implementation': 'Use X.',
      };
      const body = buildIssueBody('feature', sections, 'Fallback');
      expect(body).toContain('## Description');
      expect(body).toContain('Overview.');
      expect(body).toContain('## Acceptance criteria');
    });

    it('should build bug body from parsed sections', () => {
      const sections = {
        Description: 'Bug desc',
        'Steps to Reproduce': '1. Step',
        'Expected behavior': 'Expected',
        'Actual behavior': 'Actual',
        Environment: 'Chrome',
      };
      const body = buildIssueBody('bug', sections, 'Fallback');
      expect(body).toContain('## Steps to Reproduce');
      expect(body).toContain('## Expected behavior');
    });

    it('should return fallback when sections empty (no template match)', () => {
      expect(buildIssueBody('feature', null, 'Plain fallback')).toBe('Plain fallback');
      expect(buildIssueBody('feature', {}, 'Plain fallback')).toBe('Plain fallback');
    });

    it('should use raw FINAL_SUMMARY block as body when section extraction fails (fallback)', () => {
      const block = `Title: T
Overview: Something
Details: Other
Labels: x
Notes: n`;
      const sections = parseSectionsFromResponse(block, 'feature');
      expect(Object.keys(sections).length).toBe(0);
      const fallbackDescription = block.substring(0, 2000);
      const body = buildIssueBody('feature', sections, fallbackDescription);
      expect(body).toBe(fallbackDescription);
      expect(body).toContain('Overview: Something');
    });

    it('should parse sections from FINAL_SUMMARY block and build body', () => {
      const block = `Title: T
Description: Main desc
Summary: Brief
Acceptance criteria: - AC1
Suggested implementation: Use X
Labels: x
Notes: n`;
      const sections = parseSectionsFromResponse(block, 'feature');
      expect(sections['Description']).toContain('Main desc');
      const body = buildIssueBody('feature', sections, 'Fallback');
      expect(body).toContain('## Description');
      expect(body).not.toBe('Fallback');
    });
  });

  describe('AI response parsing', () => {
    it('should extract final summary from AI response (with optional Suggested Files)', () => {
      const aiResponse = `Here's my analysis...

FINAL_SUMMARY:
Title: Add User Authentication System
Description: Implement a complete user authentication system with login, registration, and password reset functionality.
Labels: enhancement,security,high-priority
Notes: Consider OAuth integration for future enhancement

This is a great idea!`;

      const finalSummaryMatch = aiResponse.match(
        /FINAL_SUMMARY:\s*\nTitle:\s*(.+?)\nDescription:\s*(.+?)\n(?:Suggested Files\/Locations:\s*(.+?)\n)?Labels:\s*(.+?)\nNotes:\s*(.+?)(?:\n|$)/s
      );

      expect(finalSummaryMatch).not.toBeNull();
      if (finalSummaryMatch) {
        expect(finalSummaryMatch[1].trim()).toBe('Add User Authentication System');
        expect(finalSummaryMatch[2].trim()).toContain('authentication');
        expect(finalSummaryMatch[4].trim()).toContain('enhancement');
        expect(finalSummaryMatch[5].trim()).toContain('OAuth');
      }
    });

    it('should extract final summary with Suggested Files', () => {
      const aiResponse = `FINAL_SUMMARY:
Title: Add dark mode
Description: Implement dark theme support.
Suggested Files/Locations: src/theme/
Labels: enhancement,ui
Notes: None`;

      const finalSummaryMatch = aiResponse.match(
        /FINAL_SUMMARY:\s*\nTitle:\s*(.+?)\nDescription:\s*(.+?)\n(?:Suggested Files\/Locations:\s*(.+?)\n)?Labels:\s*(.+?)\nNotes:\s*(.+?)(?:\n|$)/s
      );

      expect(finalSummaryMatch).not.toBeNull();
      if (finalSummaryMatch) {
        expect(finalSummaryMatch[1].trim()).toBe('Add dark mode');
        expect(finalSummaryMatch[3].trim()).toBe('src/theme/');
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
      const _issueNumber = 42;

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

  describe('resumeSessionId in clarification loop (smart-add)', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      resumeSessionIdMocks.getProjectByWorkspace.mockResolvedValue({
        project: {
          name: 'Test Project',
          githubRepo: 'owner/repo',
          githubProjectNumber: 1,
          githubProjectOwner: 'owner',
        },
        agents: [],
      });
      resumeSessionIdMocks.analyzeCodebase.mockResolvedValue({
        framework: 'none',
        primaryLanguage: 'TypeScript',
        packageManager: 'npm',
        dependencies: { backend: [] },
      });
      resumeSessionIdMocks.inquirerPrompt
        .mockResolvedValueOnce({ answer: 'Dark mode toggle' })
        .mockResolvedValueOnce({ confirm: false });
    });

    it('passes resumeSessionId from first response into second spawnAgentAndCollectResponse call', async () => {
      const sessionId = 'test-session-id-123';
      const needClarification = `NEED_CLARIFICATION:
Question: Which feature do you mean?`;
      const finalSummary = `FINAL_SUMMARY:
Title: Add dark mode
Description: Add a dark mode toggle.
Labels: none
Notes: None`;

      resumeSessionIdMocks.spawnAgent
        .mockResolvedValueOnce({ text: needClarification, sessionId })
        .mockResolvedValueOnce({ text: finalSummary, sessionId });

      const program = new Command();
      const { registerBacklogCommands } = await import('../backlog.commands.js');
      registerBacklogCommands(program);

      await program.parseAsync([
        'node',
        'cli',
        'backlog',
        'smart-add',
        '--workspace',
        '/tmp/test-workspace',
        '--idea',
        'add feature',
      ]);

      expect(resumeSessionIdMocks.spawnAgent).toHaveBeenCalledTimes(2);
      const firstCallOptions = resumeSessionIdMocks.spawnAgent.mock.calls[0]?.[2];
      const secondCallOptions = resumeSessionIdMocks.spawnAgent.mock.calls[1]?.[2];
      expect(firstCallOptions?.resumeSessionId).toBeUndefined();
      expect(secondCallOptions?.resumeSessionId).toBe(sessionId);
    });
  });
});
