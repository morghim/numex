/**
 * Tests for RetrievalRankingService (rank, scopeScore, extractSuccessScore, tokenize, jaccard)
 */

import { describe, it, expect } from 'vitest';
import {
  RetrievalRankingService,
  type RankedEntry,
  type RetrievalFilters,
} from '../retrieval-ranking.service.js';
import type { KnowledgeBaseEntry } from '../database/repositories/knowledge-base.repository.js';

function entry(overrides: Partial<KnowledgeBaseEntry> = {}): KnowledgeBaseEntry {
  return {
    id: 'e1',
    projectId: 'p1',
    taskId: null,
    agentId: 'a1',
    contentType: 'documentation',
    content: { title: 'doc' },
    metadata: null,
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    ...overrides,
  };
}

describe('RetrievalRankingService', () => {
  const service = new RetrievalRankingService();

  describe('rank', () => {
    it('returns empty array when no results', () => {
      expect(service.rank('query', [], [], {})).toEqual([]);
    });

    it('handles empty query (jaccard with empty query set)', () => {
      const e = entry({ id: '1', content: 'some content' });
      const out = service.rank('', [e], [], {});
      expect(out).toHaveLength(1);
      expect(out[0].entry.id).toBe('1');
    });

    it('ranks text results by position', () => {
      const e1 = entry({ id: '1' });
      const e2 = entry({ id: '2' });
      const out = service.rank('x', [e1, e2], [], {});
      expect(out).toHaveLength(2);
      expect(out[0].entry.id).toBe('1');
      expect(out[0].score).toBeGreaterThanOrEqual(out[1].score);
    });

    it('filters by contentType', () => {
      const e1 = entry({ id: '1', contentType: 'api' });
      const e2 = entry({ id: '2', contentType: 'component' });
      const out = service.rank('x', [e1, e2], [], { contentType: 'api' });
      expect(out).toHaveLength(1);
      expect(out[0].entry.contentType).toBe('api');
    });

    it('filters by taskId', () => {
      const e1 = entry({ id: '1', taskId: 't1' });
      const e2 = entry({ id: '2', taskId: 't2' });
      const out = service.rank('x', [e1, e2], [], { taskId: 't1' });
      expect(out).toHaveLength(1);
      expect(out[0].entry.taskId).toBe('t1');
    });

    it('filters by agentId', () => {
      const e1 = entry({ id: '1', agentId: 'ag1' });
      const e2 = entry({ id: '2', agentId: 'ag2' });
      const out = service.rank('x', [e1, e2], [], { agentId: 'ag1' });
      expect(out).toHaveLength(1);
      expect(out[0].entry.agentId).toBe('ag1');
    });

    it('filters by timeWindowDays', () => {
      const old = entry({
        id: 'old',
        createdAt: new Date(Date.now() - 100 * 24 * 60 * 60 * 1000),
      });
      const recent = entry({
        id: 'recent',
        createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
      });
      const out = service.rank('x', [old, recent], [], { timeWindowDays: 10 });
      expect(out).toHaveLength(1);
      expect(out[0].entry.id).toBe('recent');
    });

    it('filters by successOnly when successScore < 0.5', () => {
      const low = entry({ id: '1', metadata: { successScore: 0.2 } });
      const high = entry({ id: '2', metadata: { successScore: 0.9 } });
      const out = service.rank('x', [low, high], [], { successOnly: true });
      expect(out).toHaveLength(1);
      expect(out[0].entry.metadata?.successScore).toBe(0.9);
    });

    it('merges text and semantic results and dedupes by id', () => {
      const e1 = entry({ id: 'same' });
      const text = [e1];
      const semantic = [{ ...e1, distance: 0.1 }];
      const out = service.rank('query', text, semantic, {});
      expect(out).toHaveLength(1);
      expect(out[0].breakdown).toMatchObject({
        textScore: expect.any(Number),
        semanticScore: expect.any(Number),
        freshnessScore: expect.any(Number),
        scopeScore: expect.any(Number),
        successScore: expect.any(Number),
      });
    });

    it('uses distance for semantic score when present', () => {
      const e = entry({ id: '1' });
      const out = service.rank('q', [], [{ ...e, distance: 0 }], {});
      expect(out[0].breakdown.semanticScore).toBe(1);
    });

    it('uses semantic rank when semantic result has no distance', () => {
      const e = entry({ id: '1' });
      const semanticNoDistance = [{ ...e }];
      const out = service.rank('q', [], semanticNoDistance, {});
      expect(out).toHaveLength(1);
      expect(out[0].breakdown.semanticScore).toBe(1);
    });

    it('merges when both text and semantic have multiple entries', () => {
      const e1 = entry({ id: 'a' });
      const e2 = entry({ id: 'b' });
      const out = service.rank('q', [e1, e2], [{ ...e1, distance: 0.2 }, { ...e2, distance: 0.5 }], {});
      expect(out).toHaveLength(2);
      expect(out[0].breakdown.textScore).toBeDefined();
      expect(out[0].breakdown.semanticScore).toBeDefined();
    });
  });

  describe('scopeScore (via rank with scope filters)', () => {
    it('prefers task scope when no filters', () => {
      const taskEntry = entry({ id: '1' });
      (taskEntry as any).scopeType = 'task';
      const projEntry = entry({ id: '2' });
      (projEntry as any).scopeType = 'project';
      const out = service.rank('x', [taskEntry, projEntry], [], {});
      const taskRanked = out.find((r) => (r.entry as any).scopeType === 'task');
      const projRanked = out.find((r) => (r.entry as any).scopeType === 'project');
      expect(taskRanked!.breakdown.scopeScore).toBe(1);
      expect(projRanked!.breakdown.scopeScore).toBe(0.8);
    });

    it('scores 1 when scopeType and scopeKey match', () => {
      const e = entry({ id: '1' });
      (e as any).scopeType = 'task';
      (e as any).scopeKey = 'tk1';
      const out = service.rank('x', [e], [], {
        scopeType: 'task',
        scopeKey: 'tk1',
      });
      expect(out[0].breakdown.scopeScore).toBe(1);
    });

    it('scores 0.4 when scopeType matches but scopeKey does not', () => {
      const e = entry({ id: '1' });
      (e as any).scopeType = 'task';
      (e as any).scopeKey = 'other';
      const out = service.rank('x', [e], [], {
        scopeType: 'task',
        scopeKey: 'tk1',
      });
      expect(out[0].breakdown.scopeScore).toBe(0.4);
    });

    it('scores 1 when only scopeKey matches', () => {
      const e = entry({ id: '1' });
      (e as any).scopeKey = 'k1';
      const out = service.rank('x', [e], [], { scopeKey: 'k1' });
      expect(out[0].breakdown.scopeScore).toBe(1);
    });

    it('scores 0.2 when scope does not match', () => {
      const e = entry({ id: '1' });
      (e as any).scopeType = 'project';
      (e as any).scopeKey = 'x';
      const out = service.rank('x', [e], [], {
        scopeType: 'task',
        scopeKey: 'y',
      });
      expect(out[0].breakdown.scopeScore).toBe(0.2);
    });
  });

  describe('extractSuccessScore (via rank)', () => {
    it('uses entry.successScore when finite 0-1', () => {
      const e = entry({ id: '1' });
      (e as any).successScore = 0.7;
      const out = service.rank('x', [e], [], {});
      expect(out[0].breakdown.successScore).toBe(0.7);
    });

    it('uses metadata.successScore when present', () => {
      const e = entry({ id: '1', metadata: { successScore: 0.6 } });
      const out = service.rank('x', [e], [], {});
      expect(out[0].breakdown.successScore).toBe(0.6);
    });

    it('returns 0.5 when successOnly is false and no score', () => {
      const e = entry({ id: '1' });
      const out = service.rank('x', [e], [], { successOnly: false });
      expect(out[0].breakdown.successScore).toBe(0.5);
    });
  });
});
