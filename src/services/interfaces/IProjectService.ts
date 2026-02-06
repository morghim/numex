/**
 * Project Service Interface
 * Contract for project management operations.
 */

export interface IProjectService {
  /** Get project by workspace path */
  getProjectByWorkspace(workspacePath: string): Promise<{ project: { id: string; name: string; [key: string]: unknown } } | null>;

  /** Get project by GitHub repo (owner/name) */
  getProjectByGithubRepo(repo: string): Promise<{ project: { id: string; name: string; [key: string]: unknown } } | null>;
}
