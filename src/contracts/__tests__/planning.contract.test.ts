/**
 * Tests for planning.contract (parsePlanningOutput, planningContractToMarkdown, extractJsonBlock via parse)
 */

import { describe, it, expect } from 'vitest';
import {
  planningTodoPrioritySchema,
  planningTodoSchema,
  planningOutputSchema,
  parsePlanningOutput,
  planningContractToMarkdown,
  type PlanningOutputContract,
} from '../planning.contract.js';

describe('planning.contract', () => {
  describe('planningTodoPrioritySchema', () => {
    it('accepts valid priorities', () => {
      expect(planningTodoPrioritySchema.parse('critical')).toBe('critical');
      expect(planningTodoPrioritySchema.parse('high')).toBe('high');
      expect(planningTodoPrioritySchema.parse('medium')).toBe('medium');
      expect(planningTodoPrioritySchema.parse('low')).toBe('low');
    });

    it('rejects invalid priority', () => {
      expect(() => planningTodoPrioritySchema.parse('x')).toThrow();
    });
  });

  describe('planningTodoSchema', () => {
    it('requires title min 3 chars and defaults priority', () => {
      const out = planningTodoSchema.parse({ title: 'Fix bug' });
      expect(out.title).toBe('Fix bug');
      expect(out.priority).toBe('medium');
    });

    it('accepts description and custom priority', () => {
      const out = planningTodoSchema.parse({
        title: 'Task',
        description: 'Desc',
        priority: 'high',
      });
      expect(out.description).toBe('Desc');
      expect(out.priority).toBe('high');
    });
  });

  describe('planningOutputSchema', () => {
    it('requires plan and defaults arrays', () => {
      const out = planningOutputSchema.parse({ plan: 'Do it' });
      expect(out.plan).toBe('Do it');
      expect(out.risks).toEqual([]);
      expect(out.testPlan).toEqual([]);
      expect(out.rollback).toEqual([]);
      expect(out.filesToInspect).toEqual([]);
      expect(out.todos).toEqual([]);
    });

    it('accepts full object', () => {
      const out = planningOutputSchema.parse({
        summary: 'S',
        plan: 'P',
        risks: ['R1'],
        testPlan: ['T1'],
        rollback: ['B1'],
        filesToInspect: ['f.ts'],
        todos: [{ title: 'Todo', priority: 'high' }],
      });
      expect(out.summary).toBe('S');
      expect(out.risks).toEqual(['R1']);
      expect(out.todos[0].title).toBe('Todo');
    });
  });

  describe('parsePlanningOutput', () => {
    it('returns null for empty string', () => {
      expect(parsePlanningOutput('')).toBeNull();
    });

    it('extracts JSON from fenced block', () => {
      const raw = '```json\n{"plan":"P"}\n```';
      const out = parsePlanningOutput(raw);
      expect(out).not.toBeNull();
      expect(out!.plan).toBe('P');
    });

    it('extracts JSON from bare braces', () => {
      const raw = 'before {"plan":"Build it","todos":[]} after';
      const out = parsePlanningOutput(raw);
      expect(out).not.toBeNull();
      expect(out!.plan).toBe('Build it');
    });

    it('extracts JSON with nested braces from bare text', () => {
      const raw = 'text {"plan":"P","risks":[],"todos":[{"title":"Nested"}]} tail';
      const out = parsePlanningOutput(raw);
      expect(out).not.toBeNull();
      expect(out!.plan).toBe('P');
      expect(out!.todos).toHaveLength(1);
      expect(out!.todos![0].title).toBe('Nested');
    });

    it('extracts JSON with deeply nested braces (depth loop)', () => {
      const raw = 'pre {"plan":"P","extra":{"inner":{"deep":1}}} post';
      const out = parsePlanningOutput(raw);
      expect(out).not.toBeNull();
      expect(out!.plan).toBe('P');
    });

    it('extracts JSON when first closing brace returns depth to zero', () => {
      const raw = 'x {"plan":"P"} y';
      const out = parsePlanningOutput(raw);
      expect(out).not.toBeNull();
      expect(out!.plan).toBe('P');
    });

    it('returns null when extracted JSON fails schema validation', () => {
      const raw = '```json\n{"risks":[]}\n```';
      const out = parsePlanningOutput(raw);
      expect(out).toBeNull();
    });

    it('returns null when no JSON block', () => {
      expect(parsePlanningOutput('no brace here')).toBeNull();
    });

    it('returns null when braces are unbalanced (depth never returns to zero)', () => {
      const raw = 'prefix { "plan": "unclosed';
      expect(parsePlanningOutput(raw)).toBeNull();
    });

    it('returns null when JSON is invalid', () => {
      expect(parsePlanningOutput('```json\n{ invalid }\n```')).toBeNull();
    });

    it('returns null when parsed object fails schema', () => {
      expect(parsePlanningOutput('```json\n{}\n```')).toBeNull();
    });
  });

  describe('planningContractToMarkdown', () => {
    it('renders plan and default sections', () => {
      const contract: PlanningOutputContract = {
        plan: 'Step 1',
        risks: [],
        testPlan: [],
        rollback: [],
        filesToInspect: [],
        todos: [],
      };
      const md = planningContractToMarkdown(contract);
      expect(md).toContain('## Plan');
      expect(md).toContain('Step 1');
      expect(md).toContain('## Risks');
      expect(md).toContain('None noted');
      expect(md).toContain('Run relevant unit');
      expect(md).toContain('Revert commit');
      expect(md).toContain('Validate scope');
    });

    it('renders filesToInspect when present', () => {
      const contract: PlanningOutputContract = {
        plan: 'P',
        risks: [],
        testPlan: [],
        rollback: [],
        filesToInspect: ['src/a.ts'],
        todos: [],
      };
      const md = planningContractToMarkdown(contract);
      expect(md).toContain('## Files to inspect');
      expect(md).toContain('- src/a.ts');
    });

    it('renders risks, testPlan, rollback, todos', () => {
      const contract: PlanningOutputContract = {
        plan: 'P',
        risks: ['R1'],
        testPlan: ['T1'],
        rollback: ['B1'],
        filesToInspect: [],
        todos: [{ title: 'Do it', priority: 'high', description: 'd' }],
      };
      const md = planningContractToMarkdown(contract);
      expect(md).toContain('- R1');
      expect(md).toContain('- T1');
      expect(md).toContain('- B1');
      expect(md).toContain('**HIGH**');
      expect(md).toContain('Do it (d)');
    });

    it('renders todo without description (no trailing paren)', () => {
      const contract: PlanningOutputContract = {
        plan: 'P',
        risks: [],
        testPlan: [],
        rollback: [],
        filesToInspect: [],
        todos: [{ title: 'Validate scope', priority: 'medium' }],
      };
      const md = planningContractToMarkdown(contract);
      expect(md).toContain('**MEDIUM**');
      expect(md).toContain('Validate scope');
      expect(md).not.toMatch(/Validate scope\s*\(/);
    });
  });
});
