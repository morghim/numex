/**
 * Unit tests for backlog-issue-templates
 */

import { describe, it, expect } from 'vitest';
import {
  parseTypeFromResponse,
  ensureValidType,
  mergeLabels,
  buildIssueBody,
  parseSectionsFromResponse,
  DEFAULT_ISSUE_TYPE,
  getLabelForType,
  getTemplateSectionKeys,
  getTemplateDefinition,
  TYPE_TO_LABEL,
  BUG_TEMPLATE,
  FEATURE_TEMPLATE,
  ISSUE_TEMPLATES,
} from '../backlog-issue-templates.js';

describe('backlog-issue-templates', () => {
  describe('parseTypeFromResponse', () => {
    it('returns bug when Type: bug', () => {
      expect(parseTypeFromResponse('Type: bug')).toBe('bug');
      expect(parseTypeFromResponse('FINAL_SUMMARY:\nType: bug\nTitle: ...')).toBe('bug');
    });

    it('returns feature when Type: feature or missing', () => {
      expect(parseTypeFromResponse('Type: feature')).toBe('feature');
      expect(parseTypeFromResponse('No type here')).toBe(DEFAULT_ISSUE_TYPE);
    });

    it('returns task and docs', () => {
      expect(parseTypeFromResponse('Type: task')).toBe('task');
      expect(parseTypeFromResponse('Type: docs')).toBe('docs');
    });

    it('extracts Type case-insensitively', () => {
      expect(parseTypeFromResponse('Type: FEATURE')).toBe('feature');
      expect(parseTypeFromResponse('Type: Bug')).toBe('bug');
      expect(parseTypeFromResponse('Type: TASK')).toBe('task');
      expect(parseTypeFromResponse('Type: DOCS')).toBe('docs');
    });

    it('uses first occurrence when multiple Type: lines', () => {
      const block = 'Type: bug\nTitle: Fix\nDescription: x\nType: feature\nLabels: a';
      expect(parseTypeFromResponse(block)).toBe('bug');
    });

    it('returns DEFAULT_ISSUE_TYPE (feature) for unknown type', () => {
      expect(parseTypeFromResponse('Type: unknown')).toBe(DEFAULT_ISSUE_TYPE);
      expect(parseTypeFromResponse('Type: enhancement')).toBe(DEFAULT_ISSUE_TYPE);
    });
  });

  describe('ensureValidType', () => {
    it('returns valid types as-is (case-insensitive)', () => {
      expect(ensureValidType('bug')).toBe('bug');
      expect(ensureValidType('feature')).toBe('feature');
      expect(ensureValidType('FEATURE')).toBe('feature');
      expect(ensureValidType('Bug')).toBe('bug');
      expect(ensureValidType('task')).toBe('task');
      expect(ensureValidType('docs')).toBe('docs');
    });

    it('returns DEFAULT_ISSUE_TYPE (feature) when type missing or invalid', () => {
      expect(ensureValidType(undefined)).toBe(DEFAULT_ISSUE_TYPE);
      expect(ensureValidType(null)).toBe(DEFAULT_ISSUE_TYPE);
      expect(ensureValidType('')).toBe(DEFAULT_ISSUE_TYPE);
      expect(ensureValidType('unknown')).toBe(DEFAULT_ISSUE_TYPE);
      expect(ensureValidType('enhancement')).toBe(DEFAULT_ISSUE_TYPE);
    });
  });

  describe('getLabelForType / TYPE_TO_LABEL', () => {
    it('maps type to label', () => {
      expect(getLabelForType('bug')).toBe('bug');
      expect(getLabelForType('feature')).toBe('enhancement');
      expect(TYPE_TO_LABEL['task']).toBe('task');
      expect(TYPE_TO_LABEL['docs']).toBe('documentation');
    });
  });

  describe('mergeLabels', () => {
    it('prepends type label and merges suggested without duplicates', () => {
      const merged = mergeLabels('feature', ['security', 'high-priority']);
      expect(merged[0]).toBe('enhancement');
      expect(merged).toContain('security');
      expect(merged).toContain('high-priority');
    });

    it('deduplicates type label when suggested', () => {
      const merged = mergeLabels('bug', ['bug', 'urgent']);
      expect(merged.filter((l) => l.toLowerCase() === 'bug')).toHaveLength(1);
    });

    it('handles undefined suggested', () => {
      expect(mergeLabels('feature', undefined)).toEqual(['enhancement']);
    });

    it('handles empty suggested labels (only type-derived label)', () => {
      expect(mergeLabels('feature', [])).toEqual(['enhancement']);
      expect(mergeLabels('bug', [])).toEqual(['bug']);
    });
  });

  describe('buildIssueBody', () => {
    it('returns fallback when sections null or empty', () => {
      expect(buildIssueBody('feature', null, 'Fallback')).toBe('Fallback');
      expect(buildIssueBody('feature', {}, 'Fallback')).toBe('Fallback');
    });

    it('builds feature body from sections', () => {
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
      expect(body).toContain('AC1');
    });

    it('builds bug body from sections', () => {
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
      expect(body).toContain('Expected');
    });

    it('builds body from template placeholders when sections empty and usePlaceholdersForEmpty true', () => {
      const body = buildIssueBody('feature', null, 'Fallback', { usePlaceholdersForEmpty: true });
      expect(body).toContain('## Description');
      expect(body).toContain('Overview of the feature');
      expect(body).toContain('## Acceptance criteria');
      expect(body).not.toBe('Fallback');
    });

    it('returns fallback when sections empty and usePlaceholdersForEmpty false (default)', () => {
      expect(buildIssueBody('feature', null, 'Fallback')).toBe('Fallback');
      expect(buildIssueBody('feature', {}, 'Fallback')).toBe('Fallback');
    });

    it('returns fallback when sections have only non-template keys', () => {
      const sections = { Other: 'value', UnknownSection: 'x' };
      expect(buildIssueBody('feature', sections, 'Fallback')).toBe('Fallback');
      expect(buildIssueBody('bug', sections, 'Fallback')).toBe('Fallback');
    });

    it('returns fallback when sections have only empty or whitespace values', () => {
      const sections = { Description: '', Summary: '   ', 'Acceptance criteria': '' };
      expect(buildIssueBody('feature', sections, 'Fallback')).toBe('Fallback');
    });

    it('fallback: empty sections from parseSectionsFromResponse yields fallback body', () => {
      const block = 'Title: T\nOverview: Something\nDetails: Other\nLabels: x\nNotes: n';
      const sections = parseSectionsFromResponse(block, 'feature');
      expect(Object.keys(sections).length).toBe(0);
      const body = buildIssueBody('feature', sections, 'Plain fallback description');
      expect(body).toBe('Plain fallback description');
    });
  });

  describe('getTemplateSectionKeys', () => {
    it('returns bug sections for bug', () => {
      const keys = getTemplateSectionKeys('bug');
      expect(keys).toContain('Steps to Reproduce');
      expect(keys).toContain('Expected behavior');
    });

    it('returns feature sections for feature/task/docs', () => {
      expect(getTemplateSectionKeys('feature')).toContain('Acceptance criteria');
      expect(getTemplateSectionKeys('task')).toContain('Summary');
    });
  });

  describe('Bug and Feature template definitions', () => {
    it('BUG_TEMPLATE has sectionKeys and placeholders', () => {
      expect(BUG_TEMPLATE.sectionKeys).toEqual([
        'Description',
        'Steps to Reproduce',
        'Expected behavior',
        'Actual behavior',
        'Environment',
      ]);
      expect(BUG_TEMPLATE.placeholders).toBeDefined();
      expect(BUG_TEMPLATE.placeholders!['Steps to Reproduce']).toContain('Step');
      expect(BUG_TEMPLATE.placeholders!['Expected behavior']).toBeDefined();
    });

    it('FEATURE_TEMPLATE has sectionKeys and placeholders', () => {
      expect(FEATURE_TEMPLATE.sectionKeys).toEqual([
        'Description',
        'Summary',
        'Acceptance criteria',
        'Suggested implementation',
      ]);
      expect(FEATURE_TEMPLATE.placeholders).toBeDefined();
      expect(FEATURE_TEMPLATE.placeholders!['Acceptance criteria']).toContain('Criterion');
    });

    it('getTemplateDefinition returns BUG_TEMPLATE for bug', () => {
      expect(getTemplateDefinition('bug')).toBe(BUG_TEMPLATE);
    });

    it('getTemplateDefinition returns FEATURE_TEMPLATE for feature/task/docs', () => {
      expect(getTemplateDefinition('feature')).toBe(FEATURE_TEMPLATE);
      expect(getTemplateDefinition('task')).toBe(FEATURE_TEMPLATE);
      expect(getTemplateDefinition('docs')).toBe(FEATURE_TEMPLATE);
    });

    it('ISSUE_TEMPLATES maps bug to BUG_TEMPLATE and feature/task/docs to FEATURE_TEMPLATE', () => {
      expect(ISSUE_TEMPLATES.bug).toBe(BUG_TEMPLATE);
      expect(ISSUE_TEMPLATES.feature).toBe(FEATURE_TEMPLATE);
      expect(ISSUE_TEMPLATES.task).toBe(FEATURE_TEMPLATE);
      expect(ISSUE_TEMPLATES.docs).toBe(FEATURE_TEMPLATE);
    });
  });

  describe('parseSectionsFromResponse', () => {
    it('extracts feature sections from block', () => {
      const block = `Title: T
Description: Main desc
Summary: Brief
Acceptance criteria: - AC1
Suggested implementation: Use X
Labels: x
Notes: n`;
      const sections = parseSectionsFromResponse(block, 'feature');
      expect(sections['Description']).toContain('Main desc');
      expect(sections['Summary']).toContain('Brief');
      expect(sections['Acceptance criteria']).toContain('AC1');
    });

    it('extracts bug sections from block', () => {
      const block = `Title: T
Description: Bug desc
Steps to Reproduce: 1. Click
Expected behavior: Should work
Actual behavior: Fails
Environment: Chrome
Labels: bug
Notes: n`;
      const sections = parseSectionsFromResponse(block, 'bug');
      expect(sections['Description']).toContain('Bug desc');
      expect(sections['Steps to Reproduce']).toContain('Click');
      expect(sections['Expected behavior']).toContain('Should work');
    });

    it('returns empty sections when block has wrong/missing section names (fallback path)', () => {
      const block = `Title: T
Overview: Something
Details: Other
Labels: x
Notes: n`;
      const sections = parseSectionsFromResponse(block, 'feature');
      expect(Object.keys(sections).length).toBe(0);
      const body = buildIssueBody('feature', sections, 'Plain fallback description');
      expect(body).toBe('Plain fallback description');
    });

    it('returns empty sections for empty or whitespace-only block (fallback-safe)', () => {
      expect(Object.keys(parseSectionsFromResponse('', 'feature')).length).toBe(0);
      expect(Object.keys(parseSectionsFromResponse('   \n\t  ', 'feature')).length).toBe(0);
    });
  });
});
