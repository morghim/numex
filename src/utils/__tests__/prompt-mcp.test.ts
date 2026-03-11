/**
 * Unit Tests for MCP Prompt Enhancement Utilities
 * Tests prompt enhancement with MCP todo instructions
 */

import { describe, it, expect } from 'vitest';
import { getMCPTodoInstructions, getTodoSummary, enhancePromptWithMCPTodo, countPromptTokens } from '../prompt-mcp';

describe('MCP Prompt Enhancement Utilities', () => {
  describe('getMCPTodoInstructions', () => {
    it('should return MCP instructions', () => {
      const instructions = getMCPTodoInstructions();

      expect(instructions).toContain('MCP Todo Server Integration');
      expect(instructions).toContain('Available MCP Todo Operations');
      expect(instructions).toBeDefined();
      expect(instructions.length).toBeGreaterThan(0);
    });

    it('should include todo operations', () => {
      const instructions = getMCPTodoInstructions();

      expect(instructions).toContain('List todos');
      expect(instructions).toContain('Create todos');
      expect(instructions).toContain('Update todo status');
      expect(instructions).toContain('Delete todos');
      expect(instructions).toContain('Search todos');
    });

    it('should include status values', () => {
      const instructions = getMCPTodoInstructions();

      expect(instructions).toContain('pending');
      expect(instructions).toContain('in_progress');
      expect(instructions).toContain('completed');
      expect(instructions).toContain('blocked');
    });

    it('should include best practices', () => {
      const instructions = getMCPTodoInstructions();

      expect(instructions).toContain('Best Practices');
      expect(instructions).toContain('Check existing todos');
      expect(instructions).toContain('Update todo status');
      expect(instructions).toContain('Mark todos as completed');
    });

    it('should include example usage', () => {
      const instructions = getMCPTodoInstructions();

      expect(instructions).toContain('Example Usage');
    });

    it('should include workspace routing guidance when provided', () => {
      const instructions = getMCPTodoInstructions({
        workspacePath: '/workspaces/project-a',
        taskId: 'task-123',
      });

      expect(instructions).toContain('workspace_path');
      expect(instructions).toContain('/workspaces/project-a');
      expect(instructions).toContain('listId');
      expect(instructions).toContain('task-123');
    });
  });

  describe('getTodoSummary', () => {
    it('should handle empty todo list', () => {
      const summary = getTodoSummary([]);

      expect(summary).toBe('No todos available.');
    });

    it('should group todos by status', () => {
      const todos = [
        { id: '1', title: 'Todo 1', status: 'pending', priority: 'high' },
        { id: '2', title: 'Todo 2', status: 'in_progress', priority: 'medium' },
        { id: '3', title: 'Todo 3', status: 'completed', priority: 'low' },
        { id: '4', title: 'Todo 4', status: 'blocked', priority: 'high' },
      ] as any;

      const summary = getTodoSummary(todos);

      expect(summary).toContain('In Progress (1)');
      expect(summary).toContain('Pending (1)');
      expect(summary).toContain('Completed (1)');
      expect(summary).toContain('Blocked (1)');
    });

    it('should show in_progress first', () => {
      const todos = [
        { id: '1', title: 'Pending task', status: 'pending', priority: 'high' },
        { id: '2', title: 'Active task', status: 'in_progress', priority: 'high' },
      ] as any;

      const summary = getTodoSummary(todos);
      const inProgressIndex = summary.indexOf('In Progress');
      const pendingIndex = summary.indexOf('Pending');

      expect(inProgressIndex).toBeLessThan(pendingIndex);
    });

    it('should include priority in todo items', () => {
      const todos = [
        { id: '1', title: 'High priority', status: 'pending', priority: 'high' },
      ] as any;

      const summary = getTodoSummary(todos);

      expect(summary).toContain('Priority: high');
    });

    it('should show total counts', () => {
      const todos = [
        { id: '1', title: 'T1', status: 'pending', priority: 'high' },
        { id: '2', title: 'T2', status: 'completed', priority: 'low' },
        { id: '3', title: 'T3', status: 'in_progress', priority: 'medium' },
      ] as any;

      const summary = getTodoSummary(todos);

      expect(summary).toContain('Total: 3 todos');
      expect(summary).toContain('1 completed');
      expect(summary).toContain('1 pending');
      expect(summary).toContain('1 in progress');
    });

    it('should handle multiple todos of same status', () => {
      const todos = [
        { id: '1', title: 'T1', status: 'pending', priority: 'high' },
        { id: '2', title: 'T2', status: 'pending', priority: 'medium' },
        { id: '3', title: 'T3', status: 'pending', priority: 'low' },
      ] as any;

      const summary = getTodoSummary(todos);

      expect(summary).toContain('Pending (3)');
      expect(summary).toContain('T1');
      expect(summary).toContain('T2');
      expect(summary).toContain('T3');
    });

    it('should format todo with brackets', () => {
      const todos = [
        { id: '1', title: 'Task', status: 'in_progress', priority: 'high' },
      ] as any;

      const summary = getTodoSummary(todos);

      expect(summary).toContain('[IN PROGRESS]');
    });

    it('should show completed todos last', () => {
      const todos = [
        { id: '1', title: 'Done', status: 'completed', priority: 'high' },
        { id: '2', title: 'Pending', status: 'pending', priority: 'high' },
      ] as any;

      const summary = getTodoSummary(todos);
      const completedIndex = summary.indexOf('Completed');
      const pendingIndex = summary.indexOf('Pending');

      expect(completedIndex).toBeGreaterThan(pendingIndex);
    });

    it('should include section headers', () => {
      const todos = [
        { id: '1', title: 'Task', status: 'pending', priority: 'high' },
      ] as any;

      const summary = getTodoSummary(todos);

      expect(summary).toContain('## Current Todos');
    });
  });

  describe('enhancePromptWithMCPTodo', () => {
    it('should add MCP instructions to prompt', () => {
      const basePrompt = 'Please complete this task';
      const enhanced = enhancePromptWithMCPTodo(basePrompt);

      expect(enhanced).toContain(basePrompt);
      expect(enhanced).toContain('MCP Todo Server Integration');
    });

    it('should include todo summary when provided', () => {
      const basePrompt = 'Complete the task';
      const todos = [
        { id: '1', title: 'Todo 1', status: 'pending', priority: 'high' },
      ] as any;
      const enhanced = enhancePromptWithMCPTodo(basePrompt, todos);

      expect(enhanced).toContain('Current Todos');
      expect(enhanced).toContain('Todo 1');
    });

    it('should work without todos', () => {
      const basePrompt = 'Complete the task';
      const enhanced = enhancePromptWithMCPTodo(basePrompt);

      expect(enhanced).toContain(basePrompt);
      expect(enhanced).toContain('MCP Todo Server');
      expect(enhanced).not.toContain('Current Todos');
    });

    it('should maintain original prompt content', () => {
      const basePrompt = 'Fix bug in authentication module';
      const enhanced = enhancePromptWithMCPTodo(basePrompt);

      expect(enhanced).toContain('Fix bug in authentication module');
    });

    it('should add instructions after prompt', () => {
      const basePrompt = 'Task description';
      const enhanced = enhancePromptWithMCPTodo(basePrompt);

      const promptIndex = enhanced.indexOf('Task description');
      const instructionsIndex = enhanced.indexOf('MCP Todo Server');

      expect(instructionsIndex).toBeGreaterThan(promptIndex);
    });

    it('should handle empty todo array', () => {
      const basePrompt = 'Task';
      const enhanced = enhancePromptWithMCPTodo(basePrompt, []);

      expect(enhanced).toContain('No todos are currently available');
    });

    it('should combine prompt, todos, and instructions', () => {
      const basePrompt = 'Implement feature';
      const todos = [
        { id: '1', title: 'Design', status: 'completed', priority: 'high' },
        { id: '2', title: 'Code', status: 'in_progress', priority: 'high' },
      ] as any;
      const enhanced = enhancePromptWithMCPTodo(basePrompt, todos);

      expect(enhanced).toContain('Implement feature');
      expect(enhanced).toContain('Design');
      expect(enhanced).toContain('Code');
      expect(enhanced).toContain('MCP Todo Server');
    });

    it('should preserve multiline prompts', () => {
      const basePrompt = 'Task line 1\nTask line 2\nTask line 3';
      const enhanced = enhancePromptWithMCPTodo(basePrompt);

      expect(enhanced).toContain('Task line 1');
      expect(enhanced).toContain('Task line 2');
      expect(enhanced).toContain('Task line 3');
    });

    it('should skip static MCP instructions when resumingSession is true (saves tokens)', () => {
      const basePrompt = 'Continue the task';
      const todos = [{ id: '1', title: 'Next step', status: 'pending', priority: 'high' }] as any;
      const enhanced = enhancePromptWithMCPTodo(basePrompt, todos, { resumingSession: true });

      expect(enhanced).toContain(basePrompt);
      expect(enhanced).toContain('Current Todos');
      expect(enhanced).toContain('Next step');
      // Long static block should be omitted when resuming
      expect(enhanced).not.toContain('Available MCP Todo Operations');
      expect(enhanced).not.toContain('Best Practices');
    });

    it('should omit static instructions and note when resuming with no todos', () => {
      const basePrompt = 'Continue';
      const enhanced = enhancePromptWithMCPTodo(basePrompt, undefined, { resumingSession: true });

      expect(enhanced).toBe(basePrompt);
    });

    it('should include workspace routing and shared task id guidance', () => {
      const basePrompt = 'Implement the change';
      const todos = [{ id: '1', title: 'Task', status: 'pending', priority: 'high' }] as any;
      const enhanced = enhancePromptWithMCPTodo(basePrompt, todos, {
        workspacePath: '/workspaces/project-a',
        taskId: 'task-123',
      });

      expect(enhanced).toContain('workspace_path');
      expect(enhanced).toContain('/workspaces/project-a');
      expect(enhanced).toContain('Shared Todo List ID');
      expect(enhanced).toContain('task-123');
    });
  });

  describe('countPromptTokens', () => {
    it('returns token count for prompt string', () => {
      const n = countPromptTokens('Hello world');
      expect(n).toBeGreaterThan(0);
      expect(Number.isInteger(n)).toBe(true);
    });

    it('returns 0 for empty string', () => {
      expect(countPromptTokens('')).toBe(0);
    });
  });

  describe('Integration scenarios', () => {
    it('should create comprehensive enhanced prompt', () => {
      const basePrompt = 'Implement user authentication';
      const todos = [
        { id: '1', title: 'Setup database', status: 'completed', priority: 'high' },
        { id: '2', title: 'Create auth routes', status: 'in_progress', priority: 'high' },
        { id: '3', title: 'Add tests', status: 'pending', priority: 'medium' },
      ] as any;

      const enhanced = enhancePromptWithMCPTodo(basePrompt, todos);

      expect(enhanced).toContain('Implement user authentication');
      expect(enhanced).toContain('Setup database');
      expect(enhanced).toContain('Create auth routes');
      expect(enhanced).toContain('Add tests');
      expect(enhanced).toContain('MCP Todo Server');
      expect(enhanced).toContain('In Progress (1)');
      expect(enhanced).toContain('Pending (1)');
      expect(enhanced).toContain('Completed (1)');
    });

    it('should provide actionable guidance', () => {
      const enhanced = enhancePromptWithMCPTodo('Task');

      expect(enhanced).toContain('Best Practices');
      expect(enhanced).toContain('Example Usage');
    });
  });
});
