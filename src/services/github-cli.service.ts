/**
 * GitHub CLI Service
 * Wrapper around gh CLI for GitHub operations
 */

import { execSync } from 'child_process';
import { logger } from '../utils/logger.js';
import { errorWithCause } from '../utils/error-with-cause.js';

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
      const stderr = error.stderr?.toString() || '';
      const stdout = error.stdout?.toString() || '';
      const errorMessage = stderr || error.message || 'Unknown error';
      
      // Log more details for debugging
      if (process.env.DEBUG_GITHUB_CLI) {
        logger.error(`GitHub CLI command failed: gh ${command}`);
        logger.error(`STDERR: ${stderr}`);
        logger.error(`STDOUT: ${stdout}`);
      }
      
      const err = new Error(`GitHub CLI error: ${errorMessage}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
    }
  }

  /**
   * Execute gh command without JSON parsing
   */
  private execGhRaw(command: string): string {
    try {
      const output = execSync(`gh ${command}`, {
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      return output.trim();
    } catch (error: any) {
      const stderr = error.stderr?.toString() || '';
      const stdout = error.stdout?.toString() || '';
      const errorMessage = stderr || error.message || 'Unknown error';
      
      // Log more details for debugging
      if (process.env.DEBUG_GITHUB_CLI) {
        logger.error(`GitHub CLI command failed: gh ${command}`);
        logger.error(`STDERR: ${stderr}`);
        logger.error(`STDOUT: ${stdout}`);
      }
      
      const err = new Error(`GitHub CLI error: ${errorMessage}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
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
      const err = new Error(`Failed to list projects for ${owner}: ${error.message}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
    }
  }

  /**
   * Get project details
   * Uses GraphQL API via gh api command to get project by ID
   */
  async getProject(projectId: string): Promise<GitHubProject> {
    try {
      // Try using GraphQL API first (more reliable for project IDs)
      try {
        const query = `
          query($id: ID!) {
            node(id: $id) {
              ... on ProjectV2 {
                id
                number
                title
                url
                owner {
                  ... on Organization {
                    login
                  }
                  ... on User {
                    login
                  }
                }
              }
            }
          }
        `.replace(/\s+/g, ' ').trim();
        
        const variables = JSON.stringify({ id: projectId });
        const response = this.execGh(`api graphql -f query="${query}" -f variables='${variables}'`);
        
        if (response?.data?.node) {
          const project = response.data.node;
          return {
            id: project.id,
            number: project.number,
            title: project.title,
            url: project.url,
            owner: {
              login: project.owner.login,
            },
          };
        }
      } catch (graphqlError: any) {
        // Fallback: try to find project in list by ID
        logger.info(`GraphQL query failed, trying fallback method: ${graphqlError.message}`);
      }
      
      // Fallback: Search in projects list
      // Extract owner from project ID or try common owners
      // For now, try to list projects and find by ID
      const owners = ['morghim']; // Could be made configurable
      
      for (const owner of owners) {
        try {
          const projects = await this.listProjects(owner);
          const project = projects.find((p: any) => p.id === projectId);
          if (project) {
            return project;
          }
        } catch (listError: any) {
          // Continue to next owner
          continue;
        }
      }
      
      // Last resort: try direct view command (might work if projectId is actually a number)
      return this.execGh(`project view ${projectId} --format json`);
    } catch (error: any) {
      const err = new Error(`Failed to get project ${projectId}: ${error.message}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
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
      const err = new Error(`Failed to list items for project ${projectId}: ${error.message}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
    }
  }

  /**
   * Get project item details
   */
  async getProjectItem(projectId: string, itemId: string): Promise<GitHubProjectItem> {
    try {
      return this.execGh(`project item-view ${projectId} --item-id ${itemId} --format json`);
    } catch (error: any) {
      const err = new Error(`Failed to get item ${itemId} from project ${projectId}: ${error.message}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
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
      const err = new Error(`Failed to update field ${fieldId} for item ${itemId}: ${error.message}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
    }
  }

  /**
   * Add issue to GitHub Project
   * Uses project number with --owner flag (required by GitHub CLI)
   * @param projectNumber - GitHub Project number (e.g., 2)
   * @param owner - Project owner (e.g., "morghim")
   * @param issueUrl - Full URL of the issue to add
   */
  async addIssueToProject(
    projectNumber: number | string,
    owner: string,
    issueUrl: string
  ): Promise<GitHubProjectItem> {
    try {
      // GitHub CLI requires project number with --owner flag
      // Format: gh project item-add <number> --owner <owner> --url <issueUrl>
      const cmd = `project item-add ${projectNumber} --owner ${owner} --url ${issueUrl}`;
      
      // Execute the add command
      try {
        this.execGhRaw(cmd);
      } catch (addError: any) {
        // Check if issue is already in project
        const errorMsg = addError.message?.toLowerCase() || '';
        if (errorMsg.includes('already') || errorMsg.includes('duplicate')) {
          logger.info(`ℹ️  Issue already in project, finding existing item...`);
        } else {
          throw addError;
        }
      }

      const findItem = (items: GitHubProjectItem[]): GitHubProjectItem | undefined => {
        let added = items.find(item => item.content?.url === issueUrl);
        if (!added) {
          const issueNumberMatch = issueUrl.match(/issues\/(\d+)/);
          if (issueNumberMatch) {
            const num = parseInt(issueNumberMatch[1], 10);
            added = items.find(item => item.content?.number === num);
          }
        }
        if (!added) {
          const normalizedUrl = issueUrl.toLowerCase();
          added = items.find(item => item.content?.url?.toLowerCase() === normalizedUrl);
        }
        return added;
      };

      const maxAttempts = 3;
      const delayMs = 1500;
      let addedItem: GitHubProjectItem | undefined;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const items = await this.listProjectItems(projectNumber.toString(), owner);
        addedItem = findItem(items);
        if (addedItem) break;
        if (attempt < maxAttempts) {
          logger.info(`⏳ Item not yet visible in API, retrying in ${delayMs}ms (attempt ${attempt}/${maxAttempts})...`);
          await new Promise(resolve => setTimeout(resolve, delayMs));
        }
      }

      if (!addedItem) {
        throw new Error(
          `Failed to find added item in project. ` +
          `Issue URL: ${issueUrl}. The item may have been added but is not yet visible in the API.`
        );
      }

      return addedItem;
    } catch (error: any) {
      const err = new Error(`Failed to add issue to project ${projectNumber}: ${error.message}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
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
        const err = new Error(`Failed to get project fields for ${projectId}: ${error.message}`);
        (err as Error & { cause?: unknown }).cause = fallbackError;
        throw err;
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
      const err = new Error(`Failed to set item ${itemId} status to ${status}: ${error.message}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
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
      const err = new Error(`Failed to set item ${itemId} to backlog: ${error.message}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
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
      const err = new Error(`Failed to create comment on issue ${issueNumber}: ${error.message}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
    }
  }

  /**
   * Get issue details
   */
  async getIssue(repo: string, issueNumber: number): Promise<GitHubIssue> {
    try {
      return this.execGh(`issue view ${issueNumber} --repo ${repo} --json number,title,body,state,url`);
    } catch (error: any) {
      const err = new Error(`Failed to get issue ${issueNumber}: ${error.message}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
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
      const err = new Error(`Failed to create PR: ${error.message}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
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
      const err = new Error(`Failed to list pull requests for ${repo}: ${error.message}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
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
      const err = new Error(`Failed to clone repository ${repo}: ${error.message}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
    }
  }

  /**
   * Get repository info
   */
  async getRepo(repo: string): Promise<any> {
    try {
      return this.execGh(`repo view ${repo} --format json`);
    } catch (error: any) {
      const err = new Error(`Failed to get repository ${repo}: ${error.message}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
    }
  }
}

// Export singleton instance
export const githubCLI = new GitHubCLIService();
