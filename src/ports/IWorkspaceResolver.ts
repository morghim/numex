/**
 * Port: Resolve workspace path from repo (and optional override).
 * Implemented by infrastructure using project service / config.
 */

export interface ResolvedWorkspace {
  workspacePath: string;
  projectId?: string;
  projectName?: string;
  githubRepo?: string;
}

export interface IWorkspaceResolver {
  /**
   * Resolve workspace path for a GitHub repo.
   * @param repo - e.g. "owner/repo"
   * @param workspacePathOverride - if set, use this path when valid
   */
  resolve(repo: string, workspacePathOverride?: string): Promise<string | undefined>;
}
