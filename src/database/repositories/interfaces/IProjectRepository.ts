/**
 * Project Repository Interface
 * Defines contract for project data access operations
 */

import { IRepository, ISoftDeletableRepository } from './IRepository.js';

/**
 * Project entity interface
 */
export interface Project {
  id: string;
  name: string;
  githubRepo: string;
  githubProjectId: string | null;
  githubProjectNumber: number | null;
  githubProjectOwner: string | null;
  workspacePath: string;
  databasePath: string;
  snapshotsDir: string;
  sessionsFile: string;
  analysis: string | null;
  config: string | null;
  createdAt: Date;
  updatedAt: Date;
  active: boolean;
}

/**
 * Create project input
 */
export interface CreateProjectInput {
  id?: string;
  githubProjectNumber?: number | null;
  githubProjectOwner?: string | null;
  name: string;
  githubRepo: string;
  githubProjectId?: string | null;
  workspacePath: string;
  databasePath: string;
  snapshotsDir: string;
  sessionsFile: string;
  analysis?: string | null;
  config?: string | null;
}

/**
 * Update project input
 */
export interface UpdateProjectInput {
  name?: string;
  githubRepo?: string;
  githubProjectId?: string | null;
  githubProjectNumber?: number | null;
  githubProjectOwner?: string | null;
  workspacePath?: string;
  analysis?: string | null;
  config?: string | null;
}

/**
 * Project repository interface
 */
export interface IProjectRepository
  extends IRepository<Project, string>,
    ISoftDeletableRepository<Project, string> {
  /**
   * Find project by name
   */
  findByName(name: string): Promise<Project | null>;

  /**
   * Find project by GitHub repository
   */
  findByGithubRepo(githubRepo: string): Promise<Project | null>;

  /**
   * Find all active projects
   */
  findAllActive(): Promise<Project[]>;

  /**
   * Find all inactive projects
   */
  findAllInactive(): Promise<Project[]>;

  /**
   * Activate project
   */
  activate(id: string): Promise<Project | null>;

  /**
   * Deactivate project
   */
  deactivate(id: string): Promise<Project | null>;

  /**
   * Update project analysis
   */
  updateAnalysis(id: string, analysis: string): Promise<Project | null>;

  /**
   * Update project config
   */
  updateConfig(id: string, config: string): Promise<Project | null>;

  /**
   * Check if project exists by name
   */
  existsByName(name: string): Promise<boolean>;

  /**
   * Check if project exists by GitHub repo
   */
  existsByGithubRepo(githubRepo: string): Promise<boolean>;
}
