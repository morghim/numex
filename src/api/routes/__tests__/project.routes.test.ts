/**
 * Unit Tests for Project Routes
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import projectRoutes from '../project.routes.js';
import { projectService } from '../../../services/project.service.js';
import { logger } from '../../../utils/logger.js';
// fs is mocked above

// Mock services
vi.mock('../../../services/project.service', () => ({
  projectService: {
    getProjectByWorkspace: vi.fn(),
    createProject: vi.fn(),
    listProjects: vi.fn(),
  },
}));

// Mock fs module - must be before imports
vi.mock('fs', () => ({
  promises: {
    access: vi.fn().mockResolvedValue(undefined),
    rm: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../../../services/agent.service', () => ({
  agentService: {
    getAgents: vi.fn(),
  },
}));

// Mock authenticate middleware
vi.mock('../../../middleware/auth.middleware', async () => {
  const actual = await vi.importActual('../../../middleware/auth.middleware');
  return {
    ...actual,
    authenticate: (req: any, res: any, next: any) => {
      req.userId = 'test-user-id';
      req.user = { id: 'test-user-id', status: 'active' };
      next();
    },
  };
});

// Mock audit log
vi.mock('../../../middleware/security.middleware', () => ({
  auditLog: (action: string) => (req: any, res: any, next: any) => next(),
}));

describe('Project Routes', () => {
  let app: express.Application;

  beforeEach(async () => {
    app = express();
    app.use(express.json());
    app.use('/api/projects', projectRoutes);
    vi.clearAllMocks();
    // Reset fs mocks to resolve successfully
    const fs = await import('fs');
    vi.mocked(fs.promises.access).mockResolvedValue(undefined);
    vi.mocked(fs.promises.rm).mockResolvedValue(undefined);
  });

  describe('GET /api/projects', () => {
    it('should list all projects', async () => {
      const mockProjects = [
        {
          id: 'project-1',
          name: 'Test Project',
          workspacePath: '/test/workspace',
          githubRepo: 'owner/repo',
        },
      ];

      // Mock getProjectByWorkspace for default workspace
      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue({
        project: mockProjects[0],
        agents: [],
      });

      const response = await request(app)
        .get('/api/projects')
        .expect(200);

      expect(response.body).toHaveProperty('projects');
      expect(Array.isArray(response.body.projects)).toBe(true);
    });

    it('should handle empty project list', async () => {
      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(null);

      const response = await request(app)
        .get('/api/projects')
        .expect(200);

      expect(response.body.projects).toEqual([]);
    });
  });

  describe('GET /api/projects/:id', () => {
    it('should get project by ID with workspacePath', async () => {
      const mockProject = {
        project: {
          id: 'project-1',
          name: 'Test Project',
          workspacePath: '/test/workspace',
        },
        agents: [],
      };

      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(mockProject);

      const response = await request(app)
        .get('/api/projects/project-1')
        .query({ workspacePath: '/test/workspace' })
        .expect(200);

      expect(response.body).toHaveProperty('project');
      // The project ID might be in project.project.id
      const projectId = response.body.project?.id || response.body.project?.project?.id;
      expect(projectId).toBe('project-1');
    });

    it('should return 404 for non-existent project', async () => {
      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(null);

      await request(app)
        .get('/api/projects/non-existent')
        .query({ workspacePath: '/test/workspace' })
        .expect(404);
    });
  });

  describe('GET /api/projects/workspace/:workspacePath', () => {
    it('should get project by workspace path', async () => {
      const mockProject = {
        project: {
          id: 'project-1',
          workspacePath: '/test/workspace',
        },
        agents: [],
      };

      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(mockProject);

      const response = await request(app)
        .get('/api/projects/workspace/%2Ftest%2Fworkspace')
        .expect(200);

      expect(response.body).toHaveProperty('project');
      expect(projectService.getProjectByWorkspace).toHaveBeenCalledWith('/test/workspace');
    });
  });

  describe('POST /api/projects', () => {
    it('should create a new project', async () => {
      const mockProject = {
        project: {
          id: 'project-1',
          name: 'New Project',
          workspacePath: '/new/workspace',
        },
        agents: [],
      };

      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(null);
      vi.mocked(projectService.createProject).mockResolvedValue(mockProject);

      // fs.access is already mocked to resolve by default
      
      // Mock createProject to return the project
      vi.mocked(projectService.createProject).mockResolvedValue({
        project: {
          id: 'project-1',
          name: 'New Project',
          workspacePath: '/new/workspace',
        },
        agents: [],
      });

      const response = await request(app)
        .post('/api/projects')
        .send({
          workspacePath: '/new/workspace',
          name: 'New Project',
          githubRepo: 'owner/repo',
        });

      if (response.status !== 201) {
        logger.info('Response status:', response.status);
        logger.info('Response body:', response.body);
      }
      
      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('project');
    });

    it('should require workspacePath', async () => {
      await request(app)
        .post('/api/projects')
        .send({
          name: 'New Project',
        })
        .expect(400);
    });

    it('should return 409 if project already exists', async () => {
      const existingProject = {
        project: { id: 'project-1', workspacePath: '/existing' },
        agents: [],
      };

      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(existingProject);

      // fs.access is already mocked to resolve by default

      await request(app)
        .post('/api/projects')
        .send({
          workspacePath: '/existing',
          name: 'Existing Project',
        })
        .expect(409);
    });
  });

  describe('DELETE /api/projects/:id', () => {
    it('should delete project', async () => {
      const mockProject = {
        project: {
          id: 'project-1',
          workspacePath: '/test/workspace',
        },
        agents: [],
      };

      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(mockProject);

      const fs = await import('fs');
      vi.mocked(fs.promises.rm).mockResolvedValue(undefined);

      const response = await request(app)
        .delete('/api/projects/project-1')
        .query({ workspacePath: '/test/workspace' })
        .expect(200);

      expect(response.body).toHaveProperty('message');
    });

    it('should require workspacePath for deletion', async () => {
      await request(app)
        .delete('/api/projects/project-1')
        .expect(400);
    });
  });
});
