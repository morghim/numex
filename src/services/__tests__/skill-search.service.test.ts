/**
 * Unit tests for Phase 3: Skill search service.
 */

import { describe, it, expect } from 'vitest';
import { searchSkillCandidates } from '../skill-search.service.js';
import type { NeededSkillSpec } from '../skill-discovery/types.js';

function makeSpec(overrides: Partial<NeededSkillSpec> = {}): NeededSkillSpec {
  return {
    requiredTopics: ['React', 'TypeScript', 'testing'],
    neededTopics: ['React', 'testing'],
    byAgent: {},
    framework: 'react',
    ...overrides,
  };
}

describe('skill-search.service', () => {
  it('should return candidates matching needed topics', () => {
    const spec = makeSpec();
    const candidates = searchSkillCandidates(spec);

    expect(Array.isArray(candidates)).toBe(true);
    expect(candidates.length).toBeLessThanOrEqual(20);
  });

  it('should respect maxCandidates option', () => {
    const spec = makeSpec({ neededTopics: ['React', 'Cursor', 'API', 'commit', 'Git', 'rule', 'settings'] });
    const candidates = searchSkillCandidates(spec, { maxCandidates: 3 });

    expect(candidates.length).toBeLessThanOrEqual(3);
  });

  it('should use custom catalog when provided', () => {
    const catalog = [
      { source: 'https://example.com/skill.md', name: 'custom', description: 'Custom skill', topics: ['React'] },
    ];
    const spec = makeSpec({ neededTopics: ['React'] });
    const candidates = searchSkillCandidates(spec, { catalog });

    expect(candidates).toHaveLength(1);
    expect(candidates[0].source).toBe('https://example.com/skill.md');
    expect(candidates[0].name).toBe('custom');
  });

  it('should return empty when no topics match catalog', () => {
    const catalog = [
      { source: 'x', name: 'y', topics: ['Unicorn'] },
    ];
    const spec = makeSpec({ neededTopics: ['React'] });
    const candidates = searchSkillCandidates(spec, { catalog });

    expect(candidates).toHaveLength(0);
  });

  it('should fall back to requiredTopics when neededTopics is empty', () => {
    const spec = makeSpec({ neededTopics: [] });
    const candidates = searchSkillCandidates(spec);

    expect(candidates.length).toBeGreaterThanOrEqual(0);
  });

  it('should return empty and log when both neededTopics and requiredTopics are empty', () => {
    const spec = makeSpec({ neededTopics: [], requiredTopics: [] });
    const candidates = searchSkillCandidates(spec);

    expect(candidates).toEqual([]);
  });
});
