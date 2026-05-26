/**
 * Unit tests for Task Classification Service
 */

import { describe, it, expect } from 'vitest';
import { classifyTask } from '../task-classification.service.js';

describe('Task Classification Service', () => {
  it('classifies plan when trigger is /plan', () => {
    const needs = classifyTask(
      { title: 'Do something', description: '', filesToModify: [], filesToRead: [] },
      '/plan'
    );
    expect(needs.taskType).toBe('plan');
  });

  it('classifies fix from title', () => {
    const needs = classifyTask({
      title: 'Fix login bug',
      description: '',
      filesToModify: ['src/auth.ts'],
      filesToRead: [],
    });
    expect(needs.taskType).toBe('fix');
    expect(needs.includeErrorPrevention).toBe(true);
  });

  it('classifies refactor from title', () => {
    const needs = classifyTask({
      title: 'Refactor auth module',
      description: '',
      filesToModify: [],
      filesToRead: [],
    });
    expect(needs.taskType).toBe('refactor');
  });

  it('sets fileListMax from file count', () => {
    const many = classifyTask({
      title: 'Implement feature',
      description: '',
      filesToModify: Array(20).fill('x'),
      filesToRead: [],
    });
    expect(many.fileListMax).toBe(15);
    const few = classifyTask({
      title: 'Fix typo',
      description: '',
      filesToModify: ['a'],
      filesToRead: [],
    });
    expect(few.fileListMax).toBeLessThanOrEqual(10);
  });

  it('suggests lower token budget for simple fix', () => {
    const needs = classifyTask({
      title: 'Fix bug',
      description: '',
      filesToModify: ['one.ts'],
      filesToRead: [],
    });
    expect(needs.suggestedMaxPromptTokens).toBe(4000);
  });
});
