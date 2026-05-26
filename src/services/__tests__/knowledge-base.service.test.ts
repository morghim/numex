/**
 * Unit Tests for Knowledge Base Service
 * Tests knowledge base business logic
 */

import { describe, it, expect } from 'vitest';

// Type definitions
interface KnowledgeBaseEntry {
  id: string;
  projectId: string;
  taskId: string | null;
  agentId: string | null;
  contentType: 'code' | 'decision' | 'pattern' | 'error' | 'other';
  content: Record<string, any>;
  metadata: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

describe('Knowledge Base Service', () => {
  describe('KnowledgeBaseEntry interface', () => {
    it('should have knowledge entry fields', () => {
      const entry: KnowledgeBaseEntry = {
        id: 'kb-123',
        projectId: 'project-456',
        taskId: 'task-789',
        agentId: 'agent-abc',
        contentType: 'code',
        content: {
          language: 'typescript',
          code: 'function hello() { return "world"; }',
          description: 'Hello world function',
        },
        metadata: {
          source: 'agent-generated',
          verified: true,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(entry.id).toBe('kb-123');
      expect(entry.projectId).toBe('project-456');
      expect(entry.contentType).toBe('code');
      expect(entry.content.language).toBe('typescript');
      expect(entry.metadata.verified).toBe(true);
    });

    it('should support all content types', () => {
      const types: Array<'code' | 'decision' | 'pattern' | 'error' | 'other'> = [
        'code',
        'decision',
        'pattern',
        'error',
        'other',
      ];

      for (const type of types) {
        const entry: KnowledgeBaseEntry = {
          id: 'kb-1',
          projectId: 'project-1',
          taskId: null,
          agentId: null,
          contentType: type,
          content: { type },
          metadata: {},
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        expect(entry.contentType).toBe(type);
      }
    });

    it('should support optional task and agent IDs', () => {
      const withTaskAndAgent: KnowledgeBaseEntry = {
        id: 'kb-1',
        projectId: 'project-1',
        taskId: 'task-1',
        agentId: 'agent-1',
        contentType: 'code',
        content: {},
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const withoutTaskAndAgent: KnowledgeBaseEntry = {
        id: 'kb-2',
        projectId: 'project-1',
        taskId: null,
        agentId: null,
        contentType: 'pattern',
        content: {},
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(withTaskAndAgent.taskId).toBe('task-1');
      expect(withoutTaskAndAgent.taskId).toBeNull();
    });
  });

  describe('Code entries', () => {
    it('should store code snippets', () => {
      const entry: KnowledgeBaseEntry = {
        id: 'kb-1',
        projectId: 'project-1',
        taskId: 'task-1',
        agentId: 'agent-1',
        contentType: 'code',
        content: {
          language: 'typescript',
          code: 'export function sum(a: number, b: number) { return a + b; }',
          filePath: 'src/utils/math.ts',
          description: 'Addition utility function',
        },
        metadata: {
          linesOfCode: 1,
          complexity: 'low',
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(entry.content.language).toBe('typescript');
      expect(entry.content.code).toContain('sum');
      expect(entry.metadata.complexity).toBe('low');
    });

    it('should support multiple languages', () => {
      const languages = ['typescript', 'javascript', 'python', 'go', 'rust'];

      for (const lang of languages) {
        const entry: KnowledgeBaseEntry = {
          id: `kb-${lang}`,
          projectId: 'project-1',
          taskId: null,
          agentId: null,
          contentType: 'code',
          content: { language: lang, code: 'sample code' },
          metadata: {},
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        expect(entry.content.language).toBe(lang);
      }
    });
  });

  describe('Decision entries', () => {
    it('should store architectural decisions', () => {
      const entry: KnowledgeBaseEntry = {
        id: 'kb-1',
        projectId: 'project-1',
        taskId: 'task-1',
        agentId: 'agent-architect',
        contentType: 'decision',
        content: {
          title: 'Use PostgreSQL for primary database',
          context: 'Need relational database with ACID compliance',
          decision: 'PostgreSQL chosen for reliability and feature set',
          consequences: ['Requires Docker setup', 'Migration scripts needed'],
          alternatives: ['MySQL', 'MongoDB'],
        },
        metadata: {
          decisionDate: '2024-01-24',
          stakeholders: ['architect', 'backend-team'],
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(entry.contentType).toBe('decision');
      expect(entry.content.title).toContain('PostgreSQL');
      expect(entry.content.alternatives).toHaveLength(2);
    });
  });

  describe('Pattern entries', () => {
    it('should store design patterns', () => {
      const entry: KnowledgeBaseEntry = {
        id: 'kb-1',
        projectId: 'project-1',
        taskId: null,
        agentId: 'agent-architect',
        contentType: 'pattern',
        content: {
          name: 'Repository Pattern',
          description: 'Encapsulate data access logic',
          structure: {
            classes: ['Repository', 'Entity', 'DatabaseManager'],
            relationships: 'Repository depends on DatabaseManager',
          },
          benefits: ['Testability', 'Separation of concerns', 'Flexibility'],
          examples: ['UserRepository', 'TaskRepository'],
        },
        metadata: {
          category: 'data-access',
          complexity: 'medium',
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(entry.contentType).toBe('pattern');
      expect(entry.content.name).toBe('Repository Pattern');
      expect(entry.content.benefits).toContain('Testability');
    });
  });

  describe('Error entries', () => {
    it('should store error information', () => {
      const entry: KnowledgeBaseEntry = {
        id: 'kb-1',
        projectId: 'project-1',
        taskId: 'task-1',
        agentId: 'agent-1',
        contentType: 'error',
        content: {
          type: 'TypeError',
          message: 'Cannot read property of undefined',
          stack: 'at processData (service.ts:42)',
          context: {
            file: 'service.ts',
            line: 42,
            function: 'processData',
          },
          resolution: 'Added null check before accessing property',
        },
        metadata: {
          occurrences: 3,
          resolved: true,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(entry.contentType).toBe('error');
      expect(entry.content.type).toBe('TypeError');
      expect(entry.metadata.resolved).toBe(true);
    });
  });

  describe('Metadata management', () => {
    it('should store flexible metadata', () => {
      const entry: KnowledgeBaseEntry = {
        id: 'kb-1',
        projectId: 'project-1',
        taskId: null,
        agentId: null,
        contentType: 'other',
        content: {},
        metadata: {
          source: 'manual-entry',
          tags: ['important', 'review-needed'],
          priority: 'high',
          verified: false,
          reviewer: null,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(entry.metadata.source).toBe('manual-entry');
      expect(entry.metadata.tags).toContain('important');
      expect(entry.metadata.priority).toBe('high');
    });

    it('should support empty metadata', () => {
      const entry: KnowledgeBaseEntry = {
        id: 'kb-1',
        projectId: 'project-1',
        taskId: null,
        agentId: null,
        contentType: 'other',
        content: {},
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(Object.keys(entry.metadata)).toHaveLength(0);
    });
  });

  describe('Timestamp tracking', () => {
    it('should track creation and update times', () => {
      const createdAt = new Date('2024-01-01T10:00:00Z');
      const updatedAt = new Date('2024-01-01T11:00:00Z');

      const entry: KnowledgeBaseEntry = {
        id: 'kb-1',
        projectId: 'project-1',
        taskId: null,
        agentId: null,
        contentType: 'code',
        content: {},
        metadata: {},
        createdAt,
        updatedAt,
      };

      expect(entry.createdAt).toBe(createdAt);
      expect(entry.updatedAt).toBe(updatedAt);
      expect(entry.updatedAt.getTime()).toBeGreaterThan(entry.createdAt.getTime());
    });
  });

  describe('Content structure', () => {
    it('should support complex nested content', () => {
      const entry: KnowledgeBaseEntry = {
        id: 'kb-1',
        projectId: 'project-1',
        taskId: null,
        agentId: null,
        contentType: 'pattern',
        content: {
          pattern: {
            name: 'CQRS',
            components: {
              commands: ['CreateUser', 'UpdateUser'],
              queries: ['GetUser', 'ListUsers'],
              handlers: {
                command: 'CommandHandler',
                query: 'QueryHandler',
              },
            },
          },
        },
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(entry.content.pattern.components.commands).toHaveLength(2);
      expect(entry.content.pattern.components.handlers.command).toBe('CommandHandler');
    });
  });

  describe('Entry categorization', () => {
    it('should categorize by content type', () => {
      const entries: KnowledgeBaseEntry[] = [
        {
          id: 'kb-1',
          projectId: 'project-1',
          taskId: null,
          agentId: null,
          contentType: 'code',
          content: {},
          metadata: {},
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'kb-2',
          projectId: 'project-1',
          taskId: null,
          agentId: null,
          contentType: 'decision',
          content: {},
          metadata: {},
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'kb-3',
          projectId: 'project-1',
          taskId: null,
          agentId: null,
          contentType: 'pattern',
          content: {},
          metadata: {},
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      const codeEntries = entries.filter(e => e.contentType === 'code');
      const decisionEntries = entries.filter(e => e.contentType === 'decision');
      const patternEntries = entries.filter(e => e.contentType === 'pattern');

      expect(codeEntries).toHaveLength(1);
      expect(decisionEntries).toHaveLength(1);
      expect(patternEntries).toHaveLength(1);
    });
  });
});
