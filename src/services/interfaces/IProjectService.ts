/**
 * Project Service Interface
 * Contract for project management operations.
 */

export interface IProjectService {
  /** Get project by workspace path */
  getProjectByWorkspace(workspacePath: string): Promise<any | null>;

  /** Get project by GitHub repo (owner/name) */
  getProjectByGithubRepo(repo: string): Promise<any | null>;
}
