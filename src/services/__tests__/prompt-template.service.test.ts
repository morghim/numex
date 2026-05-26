/**
 * Unit tests for Prompt Template Service
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  registerTemplate,
  getTemplate,
  fillPlaceholders,
  resolveTemplate,
  listTemplates,
  clearTemplates,
  registerDefaultTemplates,
} from '../prompt-template.service.js';

describe('Prompt Template Service', () => {
  beforeEach(() => {
    clearTemplates();
  });

  it('registers and retrieves template by name and version', () => {
    const t = registerTemplate({
      name: 'test',
      version: 'v1',
      body: 'Hello {{name}}',
    });
    expect(t.id).toBeDefined();
    expect(t.createdAt).toBeDefined();
    expect(getTemplate('test', 'v1')).toEqual(t);
  });

  it('returns latest by createdAt when version omitted', () => {
    registerTemplate({ name: 'x', version: 'v1', body: 'a' });
    const later = registerTemplate({ name: 'x', version: 'v2', body: 'b' });
    expect(getTemplate('x')).toEqual(later);
  });

  it('fillPlaceholders replaces {{key}} with data', () => {
    expect(fillPlaceholders('Hi {{name}}', { name: 'Alice' })).toBe('Hi Alice');
    expect(fillPlaceholders('{{a}} {{b}}', { a: 1, b: 'two' })).toBe('1 two');
    expect(fillPlaceholders('{{missing}}', {})).toBe('{{missing}}');
  });

  it('resolveTemplate returns filled prompt and token count', () => {
    registerTemplate({ name: 'greet', version: 'v1', body: 'Hello {{who}}' });
    const result = resolveTemplate('greet', { who: 'World' }, 'v1');
    expect(result).not.toBeNull();
    expect(result!.prompt).toBe('Hello World');
    expect(result!.promptTokens).toBeGreaterThan(0);
    expect(result!.templateName).toBe('greet');
    expect(result!.templateVersion).toBe('v1');
  });

  it('resolveTemplate returns null for unknown template', () => {
    expect(resolveTemplate('nonexistent', {})).toBeNull();
  });

  it('getTemplate with non-existent version returns null', () => {
    registerTemplate({ name: 'only', version: 'v1', body: 'x' });
    expect(getTemplate('only', 'v2')).toBeNull();
  });

  it('getTemplate without version returns one of same-name templates (latest by createdAt or version)', () => {
    registerTemplate({ name: 'multi', version: 'v1', body: 'first' });
    registerTemplate({ name: 'multi', version: 'v2', body: 'second' });
    registerTemplate({ name: 'multi', version: 'v0', body: 'zeroth' });
    const got = getTemplate('multi');
    expect(got).not.toBeNull();
    expect(got!.name).toBe('multi');
    expect(['v0', 'v1', 'v2']).toContain(got!.version);
  });

  it('fillPlaceholders uses empty string for undefined value', () => {
    expect(fillPlaceholders('{{a}}', { a: undefined })).toBe('');
  });

  it('getTemplate sorts by createdAt then version when multiple same name', () => {
    const t1 = registerTemplate({ name: 'same', version: 'v1', body: 'first' });
    const t2 = registerTemplate({ name: 'same', version: 'v2', body: 'second' });
    const got = getTemplate('same');
    expect(got).not.toBeNull();
    expect(got!.version).toBe('v2');
    expect(got!.body).toBe('second');
  });

  it('listTemplates returns all registered', () => {
    registerTemplate({ name: 'a', version: '1', body: 'x' });
    registerTemplate({ name: 'b', version: '1', body: 'y' });
    expect(listTemplates().length).toBe(2);
  });

  it('clearTemplates removes all', () => {
    registerTemplate({ name: 'a', version: '1', body: 'x' });
    clearTemplates();
    expect(listTemplates().length).toBe(0);
    expect(getTemplate('a')).toBeNull();
  });

  it('registerDefaultTemplates adds planning and coding templates', () => {
    registerDefaultTemplates();
    const planning = getTemplate('planning', 'v1');
    const coding = getTemplate('coding', 'v1');
    expect(planning).not.toBeNull();
    expect(planning!.body).toContain('{{taskTitle}}');
    expect(coding).not.toBeNull();
    expect(coding!.body).toContain('{{todos}}');
  });

  it('resolveTemplate fills coding template placeholders', () => {
    registerDefaultTemplates();
    const result = resolveTemplate('coding', {
      taskTitle: 'Fix bug',
      workspacePath: '/repo',
      taskDescription: 'Description',
      todos: '- [ ] Step 1',
    });
    expect(result).not.toBeNull();
    expect(result!.prompt).toContain('Fix bug');
    expect(result!.prompt).toContain('/repo');
    expect(result!.prompt).toContain('Step 1');
  });
});
