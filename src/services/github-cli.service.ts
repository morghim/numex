/**
 * GitHub CLI Service
 * Wrapper around gh CLI for GitHub operations
 */

import { execSync } from 'child_process';

export interface GitHubProject {
  id: string;
  number: number;
  title: string;
  url: string;
  owner: {
    login: string;
  };
}

export interface GitHubProjectItem {
  id: string;
  content: {
    id: string;
    number: number;
    title: string;
    body: string;
    url: string;
  };
  fieldValues: Array<{
    field: {
      id: string;
      name: string;
    };
    value: string | null;
  }>;
}

export interface GitHubIssue {
  number: number;
  title: string;
  body: string;
  state: string;
  url: string;
}

export class GitHubCLIService {
  /**
   * Execute gh command and return JSON
   */
  private execGh(command: string, parseJson = true): any {
    try {
      const output = execSync(`gh ${command}`, {
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      return parseJson ? JSON.parse(output) : output.trim();
    } catch (error: any) {
      const errorMessage = error.stderr?.toString() || error.message || 'Unknown error';
      throw new Error(`GitHub CLI error: ${errorMessage}`);
    }
  }

  /**
   * Execute gh command without JSON parsing
   */
  private execGhRaw(command: string): string {
    try {
      return execSync(`gh ${command}`, {
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
      }).trim();
    } catch (error: any) {
      const errorMessage = error.stderr?.toString() || error.message || 'Unknown error';
      throw new Error(`GitHub CLI error: ${errorMessage}`);
    }
  }

  /**
   * Check if gh CLI is installed and authenticated
   */
  async checkAuth(): Promise<boolean> {
    try {
      this.execGhRaw('auth status');
      return true;
    } catch {
      return false;
    }
  }

  /**
   * List GitHub Projects for an owner
   */
  async listProjects(owner: string): Promise<GitHubProject[]> {
    try {
      const response = this.execGh(`project list --owner ${owner} --format json`);
      // GitHub CLI returns {projects: [...], totalCount: ...}
      // Extract projects array if response is an object, otherwise return as-is
      if (response && typeof response === 'object' && !Array.isArray(response)) {
        if ('projects' in response && Array.isArray((response as any).projects)) {
          return (response as any).projects;
        }
        // If it's an object but doesn't have projects, return empty array
        return [];
      }
      // If it's already an array, return it
      if (Array.isArray(response)) {
        return response;
      }
      // Fallback: return empty array
      return [];
    } catch (error: any) {
      throw new Error(`Failed to list projects for ${owner}: ${error.message}`);
    }
  }

  /**
   * Get project details
   */
  async getProject(projectId: string): Promise<GitHubProject> {
    try {
      return this.execGh(`project view ${projectId} --format json`);
    } catch (error: any) {
      throw new Error(`Failed to get project ${projectId}: ${error.message}`);
    }
  }

  /**
   * List project items
   */
  async listProjectItems(projectId: string, owner?: string): Promise<GitHubProjectItem[]> {
    try {
      const ownerFlag = owner ? `--owner ${owner}` : '';
      const response = this.execGh(`project item-list ${projectId} ${ownerFlag} --format json`);
      // GitHub CLI returns {items: [...], totalCount: ...}
      if (response && typeof response === 'object' && !Array.isArray(response) && 'items' in response) {
        const items = (response as any).items;
        return Array.isArray(items) ? items : [];
      }
      return Array.isArray(response) ? response : [];
    } catch (error: any) {
      throw new Error(`Failed to list items for project ${projectId}: ${error.message}`);
    }
  }

  /**
   * Get project item details
   */
  async getProjectItem(projectId: string, itemId: string): Promise<GitHubProjectItem> {
    try {
      return this.execGh(`project item-view ${projectId} --item-id ${itemId} --format json`);
    } catch (error: any) {
      throw new Error(`Failed to get item ${itemId} from project ${projectId}: ${error.message}`);
    }
  }

  /**
   * Update project item field (single select)
   */
  async updateItemField(
    projectId: string,
    itemId: string,
    fieldId: string,
    optionId: string
  ): Promise<void> {
    try {
      this.execGhRaw(
        `project item-edit ${projectId} --item-id ${itemId} --field-id ${fieldId} --single-select-option-id ${optionId}`
      );
    } catch (error: any) {
      throw new Error(
        `Failed to update field ${fieldId} for item ${itemId}: ${error.message}`
      );
    }
  }

  /**
   * Add issue to GitHub Project
   */
  async addIssueToProject(
    projectId: string,
    issueId: string,
    issueUrl?: string
  ): Promise<GitHubProjectItem> {
    try {
      // Add issue to project using --url flag (recommended) or --owner-id
      // GitHub CLI prefers --url for adding issues to projects
      if (issueUrl) {
        // Use --url flag with full issue URL
        this.execGhRaw(`project item-add ${projectId} --url ${issueUrl}`);
      } else {
        // Fallback: try using issue number directly (may not work in all cases)
        // Note: --owner-id is deprecated, but we'll try it as fallback
        try {
          this.execGhRaw(`project item-add ${projectId} --url https://github.com/${issueId}`);
        } catch {
          // If that fails, we need the repo and issue number to construct URL
          throw new Error('Issue URL is required. Please provide repo and issue number.');
        }
      }
      
      // Get the newly added item
      // Note: We need to list items and find the one we just added
      const items = await this.listProjectItems(projectId);
      const addedItem = items.find(item => item.content.id === issueId);
      
      if (!addedItem) {
        throw new Error('Failed to find added item in project');
      }
      
      return addedItem;
    } catch (error: any) {
      throw new Error(
        `Failed to add issue ${issueId} to project ${projectId}: ${error.message}`
      );
    }
  }

  /**
   * Get project fields (to find backlog field)
   */
  async getProjectFields(projectId: string): Promise<Array<{
    id: string;
    name: string;
    type: string;
    options?: Array<{ id: string; name: string }>;
  }>> {
    try {
      return this.execGh(`project view ${projectId} --format json --field fields`);
    } catch (error: any) {
      // Fallback: try to get fields from project view
      try {
        const project = await this.getProject(projectId);
        // Fields might be in a different format, try alternative
        return this.execGh(`project field-list ${projectId} --format json`);
      } catch (fallbackError: any) {
        throw new Error(
          `Failed to get project fields for ${projectId}: ${error.message}`
        );
      }
    }
  }

  /**
   * Set project item status (generic)
   */
  async setItemStatus(
    projectId: string,
    itemId: string,
    status: string
  ): Promise<void> {
    try {
      const fields = await this.getProjectFields(projectId);
      const statusField = fields.find(f => 
        f.name.toLowerCase() === 'status' || 
        f.name.toLowerCase() === 'state' ||
        f.type === 'single_select'
      );
      
      if (!statusField || !statusField.options) {
        throw new Error('Could not find status field in project');
      }
      
      const statusOption = statusField.options.find(opt => 
        opt.name.toLowerCase() === status.toLowerCase() ||
        opt.name.toLowerCase() === status.toLowerCase().replace(' ', '-')
      );
      
      if (!statusOption) {
        throw new Error(`Could not find status option: ${status}`);
      }
      
      await this.updateItemField(projectId, itemId, statusField.id, statusOption.id);
    } catch (error: any) {
      throw new Error(
        `Failed to set item ${itemId} status to ${status}: ${error.message}`
      );
    }
  }

  /**
   * Set project item status to backlog
   */
  async setItemToBacklog(
    projectId: string,
    itemId: string,
    statusFieldId?: string,
    backlogOptionId?: string
  ): Promise<void> {
    try {
      // If field IDs not provided, try to find them
      if (!statusFieldId || !backlogOptionId) {
        const fields = await this.getProjectFields(projectId);
        const statusField = fields.find(f => 
          f.name.toLowerCase() === 'status' || 
          f.name.toLowerCase() === 'state' ||
          f.type === 'single_select'
        );
        
        if (!statusField || !statusField.options) {
          throw new Error('Could not find status field in project');
        }
        
        const backlogOption = statusField.options.find(opt => 
          opt.name.toLowerCase() === 'backlog' ||
          opt.name.toLowerCase() === 'todo'
        );
        
        if (!backlogOption) {
          throw new Error('Could not find backlog option in status field');
        }
        
        statusFieldId = statusField.id;
        backlogOptionId = backlogOption.id;
      }
      
      // Update item field to backlog
      await this.updateItemField(projectId, itemId, statusFieldId, backlogOptionId);
    } catch (error: any) {
      throw new Error(
        `Failed to set item ${itemId} to backlog: ${error.message}`
      );
    }
  }

  /**
   * Create issue comment
   */
  async createComment(repo: string, issueNumber: number, body: string): Promise<void> {
    try {
      // Escape body for shell
      const escapedBody = body.replace(/"/g, '\\"').replace(/\n/g, '\\n');
      this.execGhRaw(`issue comment ${issueNumber} --repo ${repo} --body "${escapedBody}"`);
    } catch (error: any) {
      throw new Error(`Failed to create comment on issue ${issueNumber}: ${error.message}`);
    }
  }

  /**
   * Get issue details
   */
  async getIssue(repo: string, issueNumber: number): Promise<GitHubIssue> {
    try {
      return this.execGh(`issue view ${issueNumber} --repo ${repo} --json number,title,body,state,url`);
    } catch (error: any) {
      throw new Error(`Failed to get issue ${issueNumber}: ${error.message}`);
    }
  }

  /**
   * Create pull request
   */
  async createPR(
    repo: string,
    title: string,
    body: string,
    head: string,
    base: string,
    draft = false
  ): Promise<any> {
    try {
      const draftFlag = draft ? '--draft' : '';
      const escapedTitle = title.replace(/"/g, '\\"');
      const escapedBody = body.replace(/"/g, '\\"').replace(/\n/g, '\\n');
      return this.execGh(
        `pr create --repo ${repo} --title "${escapedTitle}" --body "${escapedBody}" --head ${head} --base ${base} ${draftFlag} --format json`
      );
    } catch (error: any) {
      throw new Error(`Failed to create PR: ${error.message}`);
    }
  }

  /**
   * List pull requests for a repository
   */
  async listPullRequests(
    repo: string,
    state: 'open' | 'closed' | 'all' = 'open',
    limit = 20
  ): Promise<Array<{ number: number; title: string; url: string; state: string; draft?: boolean; isDraft?: boolean }>> {
    try {
      return this.execGh(
        `pr list --repo ${repo} --state ${state} --limit ${limit} --json number,title,url,state,isDraft,draft`
      );
    } catch (error: any) {
      throw new Error(`Failed to list pull requests for ${repo}: ${error.message}`);
    }
  }

  /**
   * Clone repository
   */
  async cloneRepo(repo: string, destination: string): Promise<void> {
    try {
      execSync(`gh repo clone ${repo} ${destination}`, {
        stdio: 'inherit',
      });
    } catch (error: any) {
      throw new Error(`Failed to clone repository ${repo}: ${error.message}`);
    }
  }

  /**
   * Get repository info
   */
  async getRepo(repo: string): Promise<any> {
    try {
      return this.execGh(`repo view ${repo} --format json`);
    } catch (error: any) {
      throw new Error(`Failed to get repository ${repo}: ${error.message}`);
    }
  }
}

// Export singleton instance
export const githubCLI = new GitHubCLIService();
