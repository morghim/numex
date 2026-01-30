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
import { ApiError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import { asyncHandler } from '../middleware/error-handler.middleware.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validation.middleware.js';
import { createProjectSchema, projectParamsSchema, projectQuerySchema } from '../schemas/project.schemas.js';
import path from 'path';
import { promises as fs } from 'fs';

const router = Router();

/**
 * Helper to get all projects by scanning workspaces directory for all projects
 */
async function getAllProjects(): Promise<any[]> {
  const projects: any[] = [];
  
  // Get workspaces directory (default is /app/workspaces in Docker, ./workspaces on host)
  const workspacesDir = config.workspacesDir || (config.workspacePath || './workspaces');
  
  try {
    // Check if workspaces directory exists
    await fs.access(workspacesDir);
    
    // Scan workspaces directory for all subdirectories
    const entries = await fs.readdir(workspacesDir, { withFileTypes: true });
    
    // Check each entry for projects
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      
      const workspacePath = path.join(workspacesDir, entry.name);
      
      // Check if this directory has a project database
      const dbPath = path.join(workspacePath, '.opencode', 'database.db');
      
      try {
        await fs.access(dbPath);
        
        // Try to get project from this workspace
        try {
          const project = await projectService.getProjectByWorkspace(workspacePath);
          if (project) {
            logger.info('Found project', { workspacePath, name: project.project.name });
            projects.push({
              id: project.project.id,
              name: project.project.name,
              githubRepo: project.project.githubRepo,
              workspacePath: project.project.workspacePath,
              description: project.project.config ? (() => {
                try {
                  return JSON.parse(project.project.config).description;
                } catch {
                  return null;
                }
              })() : null,
              agents: project.agents,
              createdAt: project.project.createdAt,
              updatedAt: project.project.updatedAt,
            });
          } else {
            logger.debug('No project found in workspace (database exists but no project record)', { workspacePath });
          }
        } catch (projectError: unknown) {
          logger.warn('Error loading project from workspace', {
            workspacePath,
            error: projectError instanceof Error ? projectError.message : String(projectError),
          });
          // Continue to next directory
        }
      } catch (error: any) {
        // Skip directories without projects or with inaccessible databases
        continue;
      }
    }
    
    // Also check the workspaces directory itself for a project (in case it's a single workspace)
    try {
      const rootProject = await projectService.getProjectByWorkspace(workspacesDir);
      if (rootProject) {
        // Check if not already added
        if (!projects.find(p => p.id === rootProject.project.id)) {
          projects.push({
            id: rootProject.project.id,
            name: rootProject.project.name,
            githubRepo: rootProject.project.githubRepo,
            workspacePath: rootProject.project.workspacePath,
            description: rootProject.project.config ? JSON.parse(rootProject.project.config).description : null,
            agents: rootProject.agents,
            createdAt: rootProject.project.createdAt,
            updatedAt: rootProject.project.updatedAt,
          });
        }
      }
    } catch {
      // Workspaces directory itself might not have a project, that's okay
      logger.debug('No project in workspaces directory', { workspacesDir });
    }
    
  } catch (error: unknown) {
    logger.warn('Failed to scan workspaces directory', {
      workspacesDir,
      error: error instanceof Error ? error.message : String(error),
    });
    
    // Fallback: try default workspace path
    try {
      const project = await projectService.getProjectByWorkspace(config.workspacePath);
      if (project) {
        projects.push({
          id: project.project.id,
          name: project.project.name,
          githubRepo: project.project.githubRepo,
          workspacePath: project.project.workspacePath,
          description: project.project.config ? JSON.parse(project.project.config).description : null,
          agents: project.agents,
          createdAt: project.project.createdAt,
          updatedAt: project.project.updatedAt,
        });
      }
    } catch (fallbackError: unknown) {
      logger.warn('Failed to get project from default workspace', {
        workspacePath: config.workspacePath,
        error: fallbackError instanceof Error ? fallbackError.message : String(fallbackError),
      });
    }
  }

  logger.info('Projects scanned', { count: projects.length, workspacesDir });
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
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const projects = await getAllProjects();
    res.json({ projects });
  })
);

/**
 * GET /api/projects/workspace/:workspacePath
 * Get project by workspace path
 */
router.get(
  '/workspace/:workspacePath',
  authenticate,
  auditLog('get_project_by_workspace'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const workspacePathParam = Array.isArray(req.params.workspacePath) 
      ? req.params.workspacePath[0] 
      : req.params.workspacePath;
    const workspacePath = decodeURIComponent(workspacePathParam);
    const project = await projectService.getProjectByWorkspace(workspacePath);
    if (!project) {
      throw new ApiError('Project not found', 404, 'PROJECT_NOT_FOUND');
    }
    res.json({ project });
  })
);

/**
 * GET /api/projects/:id
 * Get project by ID (requires workspacePath query param)
 */
router.get(
  '/:id',
  authenticate,
  auditLog('get_project'),
  validateParams(projectParamsSchema),
  validateQuery(projectQuerySchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { workspacePath } = req.query;
    
    if (!workspacePath) {
      // Try to find project across all known workspaces
      const projects = await getAllProjects();
      const project = projects.find((p) => p.id === req.params.id);
      
      if (!project) {
        throw new ApiError('Project not found', 404, 'PROJECT_NOT_FOUND');
      }
      
      const fullProject = await projectService.getProjectByWorkspace(project.workspacePath);
      return res.json({ project: fullProject });
    }

    const project = await projectService.getProjectByWorkspace(workspacePath as string);
    if (!project || project.project.id !== req.params.id) {
      throw new ApiError('Project not found', 404, 'PROJECT_NOT_FOUND');
    }
    res.json({ project });
  })
);

/**
 * POST /api/projects
 * Initialize a new project
 */
router.post(
  '/',
  authenticate,
  auditLog('create_project'),
  validateBody(createProjectSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const {
      workspacePath,
      githubRepo,
      name,
      description,
    } = req.body;

    logger.debug('Create project request body', { body: req.body });

    // Use provided workspacePath or fall back to config default
    let finalWorkspacePath = workspacePath || config.workspacePath;
    
    if (!finalWorkspacePath) {
      throw new ApiError(
        'workspacePath is required',
        400,
        'WORKSPACE_PATH_REQUIRED',
        {
          suggestion: 'Provide workspacePath in request body or set WORKSPACE_PATH environment variable',
        }
      );
    }

    // If path doesn't start with /workspace and doesn't start with /, 
    // assume it's a subdirectory of workspace root
    const workspaceRoot = config.workspacePath || '/workspace';
    if (!finalWorkspacePath.startsWith('/')) {
      // Relative path - prepend workspace root
      finalWorkspacePath = path.join(workspaceRoot, finalWorkspacePath);
    } else if (!finalWorkspacePath.startsWith(workspaceRoot) && !finalWorkspacePath.startsWith('/workspace')) {
      // Absolute path outside workspace - suggest using workspace root
      logger.warn('Path outside workspace root, using workspace root', { finalWorkspacePath, workspaceRoot });
      finalWorkspacePath = path.join(workspaceRoot, path.basename(finalWorkspacePath));
    }

    // Resolve to absolute path
    finalWorkspacePath = path.resolve(finalWorkspacePath);
    
    logger.debug('Using workspace path', { finalWorkspacePath });

    // Verify workspace path exists or create it if parent exists
    try {
      await fs.access(finalWorkspacePath);
      logger.debug('Workspace path exists', { finalWorkspacePath });
    } catch {
      logger.debug('Workspace path does not exist, attempting to create', { finalWorkspacePath });
      
      // Check if parent directory exists
      const parentDir = path.dirname(finalWorkspacePath);
      let parentExists = false;
      try {
        await fs.access(parentDir);
        parentExists = true;
        logger.debug('Parent directory exists', { parentDir });
      } catch {
        logger.debug('Parent directory does not exist', { parentDir });
      }

      // If parent exists and we're within the workspace root, create the directory
      const isWithinWorkspace = finalWorkspacePath.startsWith(workspaceRoot) || 
                                finalWorkspacePath.startsWith('/workspace');
      
      if (parentExists && isWithinWorkspace) {
        try {
          // Create directory with recursive option
          await fs.mkdir(finalWorkspacePath, { recursive: true });
          
          // Set permissions (755 = rwxr-xr-x)
          try {
            await fs.chmod(finalWorkspacePath, 0o755);
            // Also set permissions on parent if needed
            await fs.chmod(parentDir, 0o755);
          } catch (chmodError: unknown) {
            // chmod might fail in some environments, but directory creation succeeded
            logger.warn('Could not set permissions on workspace directory', {
              finalWorkspacePath,
              error: chmodError instanceof Error ? chmodError.message : String(chmodError),
            });
          }
          
          logger.info('Created workspace directory', { finalWorkspacePath });
        } catch (createError: unknown) {
          const msg = createError instanceof Error ? createError.message : String(createError);
          logger.error('Failed to create workspace directory', { finalWorkspacePath, error: msg });
          
          // Provide more helpful error message
          const code = createError && typeof (createError as NodeJS.ErrnoException).code === 'string'
            ? (createError as NodeJS.ErrnoException).code
            : undefined;
          if (code === 'EACCES') {
            throw new ApiError(
              'Permission denied creating workspace directory',
              500,
              'WORKSPACE_CREATE_PERMISSION_DENIED',
              {
                path: finalWorkspacePath,
                parentDir: parentDir,
                message: createError instanceof Error ? createError.message : msg,
                suggestion: 'The workspace volume may need proper permissions. Try: docker compose down && docker compose up -d to recreate volumes',
              }
            );
          }
          
          throw new ApiError(
            'Failed to create workspace directory',
            500,
            'WORKSPACE_CREATE_FAILED',
            {
              path: finalWorkspacePath,
              message: createError.message,
              code: createError.code,
            }
          );
        }
      } else {
        // List available directories to help debug
        const cwd = process.cwd();
        throw new ApiError(
          'Workspace path does not exist and cannot be created',
          400,
          'WORKSPACE_PATH_NOT_FOUND',
          {
            path: finalWorkspacePath,
            message: error.message,
            currentWorkingDirectory: cwd,
            parentDirectory: parentDir,
            parentExists: parentExists,
            workspaceRoot: workspaceRoot,
            isWithinWorkspace: isWithinWorkspace,
            suggestion: parentExists 
              ? 'The path is outside the workspace root. Use a path within /workspace'
              : 'Ensure the parent directory exists. In Docker, workspace is typically mounted at /workspace',
          }
        );
      }
    }

    // Check if project already exists
    const existing = await projectService.getProjectByWorkspace(finalWorkspacePath);
    if (existing) {
      throw new ApiError(
        'Project already exists',
        409,
        'PROJECT_EXISTS',
        { project: existing }
      );
    }

    // For now, create a simple project structure
    // In a full implementation, you'd run codebase analysis and agent setup
    const projectName = name || path.basename(finalWorkspacePath);
      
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

    // Store description in config
    const projectConfig = description ? { description } : {};

    const project = await projectService.createProject(
      projectName,
      githubRepo || '',
      finalWorkspacePath,
      null, // githubProjectId
      null, // githubProjectNumber
      null, // githubProjectOwner
      analysis,
      agents,
      projectConfig
    );

    logger.info('Project created successfully', {
      id: project.project.id,
      name: project.project.name,
      workspacePath: project.project.workspacePath,
    });

    // Return project in the same format as getAllProjects
    res.status(201).json({ 
      project: {
        id: project.project.id,
        name: project.project.name,
        githubRepo: project.project.githubRepo,
        workspacePath: project.project.workspacePath,
        description: description || null,
        agents: project.agents,
        createdAt: project.project.createdAt,
        updatedAt: project.project.updatedAt,
      }
    });
  })
);

/**
 * DELETE /api/projects/:id
 * Delete a project (requires workspacePath query param)
 */
router.delete(
  '/:id',
  authenticate,
  auditLog('delete_project'),
  validateParams(projectParamsSchema),
  validateQuery(projectQuerySchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { workspacePath } = req.query;
    
    if (!workspacePath) {
      throw new ApiError(
        'workspacePath query parameter is required',
        400,
        'WORKSPACE_PATH_REQUIRED'
      );
    }

    const project = await projectService.getProjectByWorkspace(workspacePath as string);
    if (!project || project.project.id !== req.params.id) {
      throw new ApiError('Project not found', 404, 'PROJECT_NOT_FOUND');
    }

    // Delete project directory
    const projectDir = path.join(workspacePath as string, '.opencode');
    try {
      await fs.rm(projectDir, { recursive: true, force: true });
    } catch (error: unknown) {
      logger.warn('Failed to delete project directory', {
        projectDir,
        error: error instanceof Error ? error.message : String(error),
      });
    }

    res.json({ message: 'Project deleted successfully' });
  })
);

export default router;
