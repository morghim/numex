/**
 * Project Service
 * Business logic for project management
 */

import * as path from 'path';
import { logger } from '../utils/logger.js';
import { type Dirent, promises as fs } from 'fs';
import { config } from '../config/index.js';
import { createProjectDatabase, DatabaseManager } from '../database/db.js';
import { ProjectRepository, CreateProjectInput } from '../database/repositories/project.repository.js';
import { AgentRepository, CreateAgentInput } from '../database/repositories/agent.repository.js';
import { CodebaseAnalysis } from './codebase-analysis.service.js';
import { AgentSetup } from './agent-setup.service.js';

import { Project } from '../database/repositories/project.repository.js';
import { Agent } from '../database/repositories/agent.repository.js';

export interface ProjectWithAgents {
  project: Project;
  agents: Agent[];
}

export class ProjectService {
  /**
   * Create a new project with agents
   */
  async createProject(
    name: string,
    githubRepo: string,
    workspacePath: string,
    githubProjectId: string | null,
    githubProjectNumber: number | null,
    githubProjectOwner: string | null,
    analysis: CodebaseAnalysis,
    agents: AgentSetup[],
    config?: Record<string, any>
  ): Promise<ProjectWithAgents> {
    const resolvedWorkspacePath = path.resolve(workspacePath);
    const projectDir = path.join(resolvedWorkspacePath, '.opencode');
    const databasePath = path.join(projectDir, 'database.db');
    const snapshotsDir = path.join(projectDir, 'snapshots');
    const sessionsFile = path.join(projectDir, 'sessions.json');

    // Create project directory structure
    await fs.mkdir(projectDir, { recursive: true });
    await fs.mkdir(snapshotsDir, { recursive: true });

    // Initialize database
    const dbManager = createProjectDatabase(resolvedWorkspacePath);
    await dbManager.initialize();

    // Run migrations
    const migrationsPath = path.join(process.cwd(), 'src', 'database', 'migrations');
    try {
      await dbManager.runMigrations(migrationsPath);
    } catch (error: unknown) {
      // If migrations fail, try relative path from process cwd (avoids import.meta for type-check)
      const altMigrationsPath = path.join(process.cwd(), 'src', 'database', 'migrations');
      try {
        await dbManager.runMigrations(altMigrationsPath);
      } catch (altError: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        const altErrorMessage = altError instanceof Error ? altError.message : String(altError);
        throw Object.assign(new Error(`Failed to run migrations: ${errorMessage}. Alternative path also failed: ${altErrorMessage}`), { cause: altError });
      }
    }

    // Create repositories
    const projectRepo = new ProjectRepository(dbManager);
    const agentRepo = new AgentRepository(dbManager);

    // Create project
    const projectId = `project-${Date.now()}`;
    const projectInput: CreateProjectInput = {
      id: projectId,
      name,
      githubRepo,
      githubProjectId,
      githubProjectNumber,
      githubProjectOwner,
      workspacePath: resolvedWorkspacePath,
      databasePath,
      snapshotsDir,
      sessionsFile,
      analysis: JSON.stringify(analysis),
      config: JSON.stringify(config || {}),
    };

    const project = projectRepo.create(projectInput);

    // Create agents
    const createdAgents = [];
    for (const agentSetup of agents) {
      const agentInput: CreateAgentInput = {
        projectId,
        type: agentSetup.type,
        name: agentSetup.name,
        description: agentSetup.description,
        enabled: agentSetup.enabled,
        capabilities: agentSetup.capabilities,
        specializations: agentSetup.specializations,
        filePatterns: agentSetup.filePatterns,
        fileMappings: agentSetup.fileMappings,
        labels: agentSetup.labels,
        promptConfig: agentSetup.prompt,
        validationConfig: agentSetup.validation,
        limitsConfig: agentSetup.limits,
      };

      const agent = agentRepo.create(agentInput);
      createdAgents.push(agent);
    }

    // Close database connection
    dbManager.close();

    return {
      project,
      agents: createdAgents,
    };
  }

  /**
   * Get project by name
   */
  async getProjectByName(name: string, workspacePath: string): Promise<ProjectWithAgents | null> {
    const dbManager = createProjectDatabase(workspacePath);
    await dbManager.initialize();

    const projectRepo = new ProjectRepository(dbManager);
    const agentRepo = new AgentRepository(dbManager);

    const project = projectRepo.getByName(name);
    if (!project) {
      dbManager.close();
      return null;
    }

    const agents = agentRepo.getByProject(project.id);
    dbManager.close();

    return {
      project,
      agents,
    };
  }

  /**
   * Get project by workspace path
   */
  async getProjectByWorkspace(workspacePath: string): Promise<ProjectWithAgents | null> {
    const resolvedPath = path.resolve(workspacePath);
    const databaseFile = path.join(resolvedPath, '.opencode', 'database.db');
    try {
      await fs.access(databaseFile);
    } catch {
      return null;
    }
    const dbManager = createProjectDatabase(resolvedPath);
    
    try {
      await dbManager.initialize();
    } catch {
      return null;
    }

    const projectRepo = new ProjectRepository(dbManager);
    const agentRepo = new AgentRepository(dbManager);

    // Get all projects and find one matching workspace
    const projects = projectRepo.getAll();
    // Try exact match first
    let project = projects.find((p) => p.workspacePath === resolvedPath);
    
    // If no exact match, try path resolution comparison
    if (!project) {
      project = projects.find((p) => {
        try {
          const pPath = path.resolve(p.workspacePath);
          return pPath === resolvedPath;
        } catch {
          return false;
        }
      });
    }
    
    // Log for debugging
    if (projects.length > 0 && !project) {
      logger.debug(`Project not found in ${resolvedPath}. Available projects:`, 
        projects.map(p => ({ id: p.id, name: p.name, workspacePath: p.workspacePath }))
      );
    }

    if (!project) {
      dbManager.close();
      return null;
    }

    const agents = agentRepo.getByProject(project.id);
    dbManager.close();

    return {
      project,
      agents,
    };
  }

  /**
   * Get project by GitHub repo (owner/repo).
   * Scans workspaces under config.workspacesDir and returns the project whose githubRepo matches.
   */
  async getProjectByGithubRepo(repo: string): Promise<ProjectWithAgents | null> {
    const workspacesDir = config.workspacesDir;
    let entries: Dirent[];
    try {
      entries = await fs.readdir(workspacesDir, { withFileTypes: true });
    } catch {
      return null;
    }
    const normalizedRepo = repo.replace(/^\s+|\s+$/g, '');
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      // Skip snapshot and agent worktree directories to avoid matching copied databases
      if (/_issue\d+_temp_\d+/.test(entry.name) || entry.name.includes('_agent_')) continue;
      const workspacePath = path.join(workspacesDir, entry.name);
      try {
        const projectData = await this.getProjectByWorkspace(workspacePath);
        if (projectData?.project.githubRepo === normalizedRepo) {
          return projectData;
        }
      } catch {
        continue;
      }
    }
    return null;
  }

  /**
   * List all projects
   */
  async listProjects(): Promise<Project[]> {
    const workspacesDir = config.workspacesDir;
    let entries: Dirent[];
    try {
      entries = await fs.readdir(workspacesDir, { withFileTypes: true });
    } catch {
      return [];
    }

    const projects: Project[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      if (/_issue\d+_temp_\d+/.test(entry.name) || entry.name.includes('_agent_')) continue;

      const workspacePath = path.join(workspacesDir, entry.name);
      try {
        const projectData = await this.getProjectByWorkspace(workspacePath);
        if (projectData?.project) {
          projects.push(projectData.project);
        }
      } catch {
        continue;
      }
    }

    return projects.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
}

export const projectService = new ProjectService();
