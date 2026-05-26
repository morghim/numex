/**
 * Adapter: IWorkspaceResolver implemented using project service.
 */

import type { IWorkspaceResolver } from '../ports/IWorkspaceResolver.js';
import { projectService } from '../services/project.service.js';

export class WorkspaceResolverAdapter implements IWorkspaceResolver {
  async resolve(repo: string, workspacePathOverride?: string): Promise<string | undefined> {
    if (workspacePathOverride?.trim()) return workspacePathOverride;
    const project = await projectService.getProjectByGithubRepo(repo);
    return project?.project.workspacePath ?? undefined;
  }
}

export const workspaceResolver = new WorkspaceResolverAdapter();
