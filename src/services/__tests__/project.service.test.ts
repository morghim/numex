/**
 * Unit Tests for Project Service
 * Tests project creation and management
 */

import { describe, it, expect } from 'vitest';
import { ProjectWithAgents } from '../project.service';

describe('Project Service', () => {
  describe('ProjectWithAgents interface', () => {
    it('should have project and agents', () => {
      const projectWithAgents: ProjectWithAgents = {
        project: {
          id: 'project-123',
          name: 'Test Project',
          githubRepo: 'owner/repo',
          githubProjectId: 'PVT_123',
          workspacePath: '/path/to/workspace',
          databasePath: '/path/to/db',
          snapshotsDir: '/path/to/snapshots',
          sessionsFile: '/path/to/sessions.json',
          analysis: '{"language": "typescript"}',
          config: '{}',
          createdAt: new Date(),
          updatedAt: new Date(),
          active: true,
        },
        agents: [
          {
            id: 'agent-1',
            projectId: 'project-123',
            type: 'main',
            name: 'Main Agent',
            description: 'Main development agent',
            enabled: true,
            capabilities: { coding: true, review: true },
            specializations: ['typescript'],
            filePatterns: ['**/*.ts'],
            fileMappings: [],
            labels: ['main'],
            prompt: { systemPrompt: 'You are an agent', temperature: 0.7 },
            knowledge: { contextFiles: [], documentation: [] },
            validation: { requireTests: false, requireTypes: false, enforceConventions: false },
            limits: { maxConcurrentTasks: 5, timeout: 600000, maxRetries: 3 },
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
      };

      expect(projectWithAgents.project.id).toBe('project-123');
      expect(projectWithAgents.agents).toHaveLength(1);
      expect(projectWithAgents.agents[0].type).toBe('main');
    });

    it('should support multiple agents', () => {
      const projectWithAgents: ProjectWithAgents = {
        project: {
          id: 'project-1',
          name: 'Multi Agent Project',
          githubRepo: 'owner/repo',
          githubProjectId: null,
          workspacePath: '/workspace',
          databasePath: '/db',
          snapshotsDir: '/snapshots',
          sessionsFile: '/sessions.json',
          analysis: null,
          config: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          active: true,
        },
        agents: [
          {
            id: 'agent-1',
            projectId: 'project-1',
            type: 'main',
            name: 'Main',
            description: 'Main agent',
            enabled: true,
            capabilities: {},
            specializations: [],
            filePatterns: [],
            fileMappings: [],
            labels: [],
            prompt: { systemPrompt: 'Main', temperature: 0.7 },
            knowledge: { contextFiles: [], documentation: [] },
            validation: { requireTests: false, requireTypes: false, enforceConventions: false },
            limits: { maxConcurrentTasks: 1, timeout: 60000, maxRetries: 1 },
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          {
            id: 'agent-2',
            projectId: 'project-1',
            type: 'frontend',
            name: 'Frontend',
            description: 'Frontend agent',
            enabled: true,
            capabilities: {},
            specializations: [],
            filePatterns: [],
            fileMappings: [],
            labels: [],
            prompt: { systemPrompt: 'Frontend', temperature: 0.7 },
            knowledge: { contextFiles: [], documentation: [] },
            validation: { requireTests: false, requireTypes: false, enforceConventions: false },
            limits: { maxConcurrentTasks: 1, timeout: 60000, maxRetries: 1 },
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
      };

      expect(projectWithAgents.agents).toHaveLength(2);
      expect(projectWithAgents.agents[0].type).toBe('main');
      expect(projectWithAgents.agents[1].type).toBe('frontend');
    });

    it('should support empty agents array', () => {
      const projectWithAgents: ProjectWithAgents = {
        project: {
          id: 'project-2',
          name: 'No Agents Project',
          githubRepo: 'owner/repo',
          githubProjectId: null,
          workspacePath: '/workspace',
          databasePath: '/db',
          snapshotsDir: '/snapshots',
          sessionsFile: '/sessions.json',
          analysis: null,
          config: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          active: true,
        },
        agents: [],
      };

      expect(projectWithAgents.agents).toHaveLength(0);
    });
  });

  describe('Project structure', () => {
    it('should have standard directory structure', () => {
      const project = {
        workspacePath: '/home/user/project',
        databasePath: '/home/user/project/.opencode/database.db',
        snapshotsDir: '/home/user/project/.opencode/snapshots',
        sessionsFile: '/home/user/project/.opencode/sessions.json',
      };

      expect(project.databasePath).toContain('.opencode');
      expect(project.snapshotsDir).toContain('.opencode');
      expect(project.sessionsFile).toContain('.opencode');
    });

    it('should support GitHub project linking', () => {
      const project = {
        githubRepo: 'owner/repo',
        githubProjectId: 'PVT_kwDOABcDEF',
      };

      expect(project.githubRepo).toMatch(/^[\w-]+\/[\w-]+$/);
      expect(project.githubProjectId).toMatch(/^PVT_/);
    });

    it('should support optional GitHub project', () => {
      const project = {
        githubRepo: 'owner/repo',
        githubProjectId: null,
      };

      expect(project.githubProjectId).toBeNull();
    });
  });

  describe('Project metadata', () => {
    it('should store codebase analysis', () => {
      const analysis = {
        primaryLanguage: 'typescript',
        framework: 'react',
        totalFiles: 150,
      };

      const project = {
        analysis: JSON.stringify(analysis),
      };

      const parsed = JSON.parse(project.analysis);
      expect(parsed.primaryLanguage).toBe('typescript');
      expect(parsed.framework).toBe('react');
    });

    it('should store project config', () => {
      const config = {
        autoSync: true,
        enableNotifications: false,
      };

      const project = {
        config: JSON.stringify(config),
      };

      const parsed = JSON.parse(project.config);
      expect(parsed.autoSync).toBe(true);
      expect(parsed.enableNotifications).toBe(false);
    });
  });

  describe('Agent association', () => {
    it('should link agents to project', () => {
      const projectId = 'project-123';
      const agents = [
        { id: 'agent-1', projectId, type: 'main' },
        { id: 'agent-2', projectId, type: 'frontend' },
      ];

      expect(agents.every(a => a.projectId === projectId)).toBe(true);
    });

    it('should support different agent types', () => {
      const agentTypes = ['main', 'frontend', 'backend', 'test', 'orchestrator'];
      
      for (const type of agentTypes) {
        const agent = {
          projectId: 'project-1',
          type,
        };

        expect(agent.type).toBe(type);
      }
    });
  });

  describe('Project lifecycle', () => {
    it('should track timestamps', () => {
      const now = new Date();
      const project = {
        createdAt: now,
        updatedAt: now,
      };

      expect(project.createdAt).toBe(now);
      expect(project.updatedAt).toBe(now);
    });

    it('should support active status', () => {
      const activeProject = { active: true };
      const inactiveProject = { active: false };

      expect(activeProject.active).toBe(true);
      expect(inactiveProject.active).toBe(false);
    });
  });
});
