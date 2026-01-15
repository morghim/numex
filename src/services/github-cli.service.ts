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
      return this.execGh(`project list --owner ${owner} --format json`);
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
  async listProjectItems(projectId: string): Promise<GitHubProjectItem[]> {
    try {
      return this.execGh(`project item-list ${projectId} --format json`);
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
      return this.execGh(`issue view ${issueNumber} --repo ${repo} --format json`);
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
