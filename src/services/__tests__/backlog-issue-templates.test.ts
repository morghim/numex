/**
 * Unit tests for backlog-issue-templates
 */

import { describe, it, expect } from 'vitest';
import {
  parseTypeFromResponse,
  mergeLabels,
  buildIssueBody,
  parseSectionsFromResponse,
  DEFAULT_ISSUE_TYPE,
  getLabelForType,
  getTemplateSectionKeys,
  TYPE_TO_LABEL,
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
  });
});
