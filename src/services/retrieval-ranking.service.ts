import type { KnowledgeBaseEntry } from '../database/repositories/knowledge-base.repository.js';

export interface RetrievalFilters {
  scopeType?: 'global' | 'org' | 'project' | 'task' | 'agent_session';
  scopeKey?: string;
  contentType?: KnowledgeBaseEntry['contentType'];
  taskId?: string;
  agentId?: string;
  timeWindowDays?: number;
  successOnly?: boolean;
}

export interface RankedEntry {
  entry: KnowledgeBaseEntry;
  score: number;
  breakdown: {
    textScore: number;
    semanticScore: number;
    freshnessScore: number;
    scopeScore: number;
    successScore: number;
  };
}

function tokenize(input: string): Set<string> {
  return new Set(
    input
      .toLowerCase()
      .split(/[^a-z0-9_./-]+/g)
      .filter(Boolean)
      .slice(0, 200)
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) {
    return 0;
  }
  let inter = 0;
  for (const t of Array.from(a)) {
    if (b.has(t)) {
      inter += 1;
    }
  }
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

export class RetrievalRankingService {
  rank(
    query: string,
    textResults: KnowledgeBaseEntry[],
    semanticResults: Array<KnowledgeBaseEntry & { distance?: number }>,
    filters: RetrievalFilters = {}
  ): RankedEntry[] {
    const now = Date.now();
    const queryTokens = tokenize(query);
    const map = new Map<string, RankedEntry>();

    const textLen = Math.max(textResults.length, 1);
    const semanticLen = Math.max(semanticResults.length, 1);

    const maybeAdd = (
      entry: KnowledgeBaseEntry,
      textRank: number,
      semanticRank: number,
      distance?: number
    ) => {
      if (filters.contentType && entry.contentType !== filters.contentType) {
        return;
      }
      if (filters.taskId && entry.taskId !== filters.taskId) {
        return;
      }
      if (filters.agentId && entry.agentId !== filters.agentId) {
        return;
      }

      if (typeof filters.timeWindowDays === 'number' && filters.timeWindowDays > 0) {
        const ageDays = (now - entry.createdAt.getTime()) / (1000 * 60 * 60 * 24);
        if (ageDays > filters.timeWindowDays) {
          return;
        }
      }

      const contentStr = typeof entry.content === 'string'
        ? entry.content
        : JSON.stringify(entry.content);
      const metadataStr = entry.metadata ? JSON.stringify(entry.metadata) : '';
      const entryTokens = tokenize(`${contentStr}\n${metadataStr}`);

      const textScore = textRank;
      const semanticScore = typeof distance === 'number'
        ? Math.max(0, 1 - Math.min(distance, 1))
        : semanticRank;
      const tokenScore = jaccard(queryTokens, entryTokens);
      const freshnessScore = Math.max(0, 1 - ((now - entry.createdAt.getTime()) / (1000 * 60 * 60 * 24 * 30)));
      const scopeScore = this.scopeScore(entry, filters);
      const successScore = this.extractSuccessScore(entry, filters.successOnly);

      if (filters.successOnly && successScore < 0.5) {
        return;
      }

      const score = (
        textScore * 0.25 +
        semanticScore * 0.25 +
        tokenScore * 0.2 +
        freshnessScore * 0.15 +
        scopeScore * 0.1 +
        successScore * 0.05
      );

      const existing = map.get(entry.id);
      const breakdown = {
        textScore,
        semanticScore,
        freshnessScore,
        scopeScore,
        successScore,
      };
      if (!existing || score > existing.score) {
        map.set(entry.id, { entry, score, breakdown });
      }
    };

    textResults.forEach((entry, idx) => {
      const textRank = 1 - idx / textLen;
      maybeAdd(entry, textRank, 0, undefined);
    });

    semanticResults.forEach((entry, idx) => {
      const semanticRank = 1 - idx / semanticLen;
      maybeAdd(entry, 0, semanticRank, entry.distance);
    });

    return Array.from(map.values()).sort((a, b) => b.score - a.score);
  }

  private scopeScore(entry: KnowledgeBaseEntry, filters: RetrievalFilters): number {
    const scopeType = (entry as any).scopeType as string | undefined;
    const scopeKey = (entry as any).scopeKey as string | undefined;
    if (!filters.scopeType && !filters.scopeKey) {
      return scopeType === 'task' ? 1 : scopeType === 'project' ? 0.8 : 0.6;
    }

    if (filters.scopeType && scopeType === filters.scopeType) {
      return filters.scopeKey ? (scopeKey === filters.scopeKey ? 1 : 0.4) : 1;
    }
    if (filters.scopeKey && scopeKey === filters.scopeKey) {
      return 1;
    }
    return 0.2;
  }

  private extractSuccessScore(entry: KnowledgeBaseEntry, successOnly?: boolean): number {
    const explicit = Number((entry as any).successScore);
    if (Number.isFinite(explicit) && explicit >= 0 && explicit <= 1) {
      return explicit;
    }
    const metadata = entry.metadata as Record<string, unknown> | null;
    const m = metadata && typeof metadata.successScore === 'number'
      ? metadata.successScore
      : undefined;
    if (typeof m === 'number' && m >= 0 && m <= 1) {
      return m;
    }
    return successOnly ? 0 : 0.5;
  }
}

export const retrievalRankingService = new RetrievalRankingService();
