/**
 * Project Routes
 * Handles project initialization, configuration, and management
 */

import { Router, Request, Response } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { auditLog } from '../../middleware/security.middleware.js';
import { projectService } from '../../services/project.service.js';
import { AuthenticatedRequest } from '../../middleware/auth.middleware.js';
import { config } from '../../config/index.js';
import { CodebaseAnalysis } from '../../services/codebase-analysis.service.js';
import { AgentSetup } from '../../services/agent-setup.service.js';
import path from 'path';
import { promises as fs } from 'fs';

const router = Router();

/**
 * Helper to get all projects by scanning known workspace paths
 */
async function getAllProjects(): Promise<any[]> {
  const projects: any[] = [];
  
  // Try to get project from default workspace
  try {
    const project = await projectService.getProjectByWorkspace(config.workspacePath);
    if (project) {
      projects.push({
        id: project.project.id,
        name: project.project.name,
        githubRepo: project.project.githubRepo,
        workspacePath: project.project.workspacePath,
        agents: project.agents,
      });
    }
  } catch (error: any) {
    console.warn(`Failed to get project from ${config.workspacePath}:`, error.message);
  }

  return projects;
}

/**
 * GET /api/projects
 * List all projects
 */
router.get(
  '/',
  authenticate,
  auditLog('list_projects'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const projects = await getAllProjects();
      res.json({ projects });
    } catch (error: any) {
      console.error('Error listing projects:', error);
      res.status(500).json({ error: 'Failed to list projects', message: error.message });
    }
  }
);

/**
 * GET /api/projects/workspace/:workspacePath
 * Get project by workspace path
 */
router.get(
  '/workspace/:workspacePath',
  authenticate,
  auditLog('get_project_by_workspace'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const workspacePathParam = Array.isArray(req.params.workspacePath) 
        ? req.params.workspacePath[0] 
        : req.params.workspacePath;
      const workspacePath = decodeURIComponent(workspacePathParam);
      const project = await projectService.getProjectByWorkspace(workspacePath);
      if (!project) {
        return res.status(404).json({ error: 'Project not found' });
      }
      res.json({ project });
    } catch (error: any) {
      console.error('Error getting project by workspace:', error);
      res.status(500).json({ error: 'Failed to get project', message: error.message });
    }
  }
);

/**
 * GET /api/projects/:id
 * Get project by ID (requires workspacePath query param)
 */
router.get(
  '/:id',
  authenticate,
  auditLog('get_project'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspacePath } = req.query;
      
      if (!workspacePath) {
        // Try to find project across all known workspaces
        const projects = await getAllProjects();
        const project = projects.find((p) => p.id === req.params.id);
        
        if (!project) {
          return res.status(404).json({ error: 'Project not found' });
        }
        
        const fullProject = await projectService.getProjectByWorkspace(project.workspacePath);
        return res.json({ project: fullProject });
      }

      const project = await projectService.getProjectByWorkspace(workspacePath as string);
      if (!project || project.project.id !== req.params.id) {
        return res.status(404).json({ error: 'Project not found' });
      }
      res.json({ project });
    } catch (error: any) {
      console.error('Error getting project:', error);
      res.status(500).json({ error: 'Failed to get project', message: error.message });
    }
  }
);

/**
 * POST /api/projects
 * Initialize a new project
 */
router.post(
  '/',
  authenticate,
  auditLog('create_project'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        workspacePath,
        githubRepo,
        name,
        description,
      } = req.body;

      if (!workspacePath) {
        return res.status(400).json({ error: 'workspacePath is required' });
      }

      // Verify workspace path exists
      try {
        await fs.access(workspacePath);
      } catch {
        return res.status(400).json({ error: 'Workspace path does not exist' });
      }

      // Check if project already exists
      const existing = await projectService.getProjectByWorkspace(workspacePath);
      if (existing) {
        return res.status(409).json({ 
          error: 'Project already exists',
          project: existing,
        });
      }

      // For now, create a simple project structure
      // In a full implementation, you'd run codebase analysis and agent setup
      const projectName = name || path.basename(workspacePath);
      
      // Create project using the service
      // Note: This is a simplified version - full implementation would include analysis
      const analysis: CodebaseAnalysis = {
        primaryLanguage: 'unknown',
        languages: [],
        packageManager: 'unknown',
        totalFiles: 0,
        structure: [],
        filePatterns: {
          backend: [],
          frontend: [],
          tests: [],
          config: [],
        },
        dependencies: {
          backend: [],
          frontend: [],
        },
        suggestions: {
          agents: [],
          fileMappings: {},
        },
      };

      const agents: AgentSetup[] = [];

      const project = await projectService.createProject(
        projectName,
        githubRepo || '',
        workspacePath,
        null,
        analysis,
        agents
      );

      res.status(201).json({ project });
    } catch (error: any) {
      console.error('Error initializing project:', error);
      res.status(500).json({ error: 'Failed to initialize project', message: error.message });
    }
  }
);

/**
 * DELETE /api/projects/:id
 * Delete a project (requires workspacePath query param)
 */
router.delete(
  '/:id',
  authenticate,
  auditLog('delete_project'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspacePath } = req.query;
      
      if (!workspacePath) {
        return res.status(400).json({ error: 'workspacePath query parameter is required' });
      }

      const project = await projectService.getProjectByWorkspace(workspacePath as string);
      if (!project || project.project.id !== req.params.id) {
        return res.status(404).json({ error: 'Project not found' });
      }

      // Delete project directory
      const projectDir = path.join(workspacePath as string, '.opencode');
      try {
        await fs.rm(projectDir, { recursive: true, force: true });
      } catch (error: any) {
        console.warn('Failed to delete project directory:', error.message);
      }

      res.json({ message: 'Project deleted successfully' });
    } catch (error: any) {
      console.error('Error deleting project:', error);
      res.status(500).json({ error: 'Failed to delete project', message: error.message });
    }
  }
);

export default router;
