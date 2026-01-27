/**
 * GitHub Project Backlog Service
 * Utilities for adding tasks to backlog on GitHub Projects
 */

import { githubCLI, GitHubProjectItem } from './github-cli.service.js';
import { execCommand } from '../utils/shell.js';
import { escapeShell } from '../utils/shell.js';

export interface AddTaskToBacklogOptions {
  projectId: string;
  issueNumber: number;
  repo: string;
  title?: string;
  body?: string;
  labels?: string[];
}

export interface AddTaskToBacklogResult {
  success: boolean;
  issueNumber: number;
  projectItemId?: string;
  error?: string;
}

export class GitHubProjectBacklogService {
  /**
   * Create issue and add to project backlog
   */
  async createIssueAndAddToBacklog(
    options: AddTaskToBacklogOptions
  ): Promise<AddTaskToBacklogResult> {
    try {
      // Step 1: Create issue if it doesn't exist
      let issueNumber = options.issueNumber;
      
      // Check if issue exists
      try {
        await execCommand(
          `gh issue view ${issueNumber} --repo ${options.repo}`
        );
        console.log(`ℹ️  Issue #${issueNumber} already exists`);
      } catch {
        // Issue doesn't exist, create it
        console.log(`📝 Creating issue #${issueNumber}...`);
        const title = options.title || `Task ${issueNumber}`;
        const body = options.body || '';
        const labels = options.labels?.length ? `--label ${options.labels.join(',')}` : '';
        
        const createCmd = `gh issue create --repo ${options.repo} --title ${escapeShell(title)} --body ${escapeShell(body)} ${labels}`;
        const result = await execCommand(createCmd);
        
        // Extract issue number from output
        const issueUrlMatch = result.stdout.match(/issues\/(\d+)/);
        if (issueUrlMatch) {
          issueNumber = parseInt(issueUrlMatch[1], 10);
        }
        console.log(`✅ Created issue #${issueNumber}`);
      }

      // Step 2: Get issue content ID and URL (needed for adding to project)
      const issue = await githubCLI.getIssue(options.repo, issueNumber);
      
      // Step 3: Add issue to project using issue URL
      console.log(`📋 Adding issue #${issueNumber} to project ${options.projectId}...`);
      const projectItem = await githubCLI.addIssueToProject(
        options.projectId,
        issue.number.toString(),
        issue.url // Pass issue URL to use --url flag
      );
      
      // Step 4: Set item to backlog
      console.log(`📥 Setting item to backlog...`);
      await githubCLI.setItemToBacklog(
        options.projectId,
        projectItem.id
      );
      
      console.log(`✅ Successfully added issue #${issueNumber} to backlog`);
      
      return {
        success: true,
        issueNumber,
        projectItemId: projectItem.id,
      };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`❌ Failed to add task to backlog: ${errorMessage}`);
      
      return {
        success: false,
        issueNumber: options.issueNumber,
        error: errorMessage,
      };
    }
  }

  /**
   * Add existing issue to project backlog
   */
  async addExistingIssueToBacklog(
    projectId: string,
    repo: string,
    issueNumber: number
  ): Promise<AddTaskToBacklogResult> {
    try {
      // Get issue details to get URL
      const issue = await githubCLI.getIssue(repo, issueNumber);
      
      // Add to project using issue URL
      console.log(`📋 Adding issue #${issueNumber} to project ${projectId}...`);
      const projectItem = await githubCLI.addIssueToProject(
        projectId,
        issue.number.toString(),
        issue.url // Pass issue URL to use --url flag
      );
      
      // Set to backlog
      console.log(`📥 Setting item to backlog...`);
      await githubCLI.setItemToBacklog(
        projectId,
        projectItem.id
      );
      
      console.log(`✅ Successfully added issue #${issueNumber} to backlog`);
      
      return {
        success: true,
        issueNumber,
        projectItemId: projectItem.id,
      };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`❌ Failed to add issue to backlog: ${errorMessage}`);
      
      return {
        success: false,
        issueNumber,
        error: errorMessage,
      };
    }
  }

  /**
   * Add multiple tasks to backlog
   */
  async addMultipleTasksToBacklog(
    projectId: string,
    repo: string,
    tasks: Array<{
      title: string;
      body?: string;
      labels?: string[];
    }>
  ): Promise<Array<AddTaskToBacklogResult>> {
    const results: Array<AddTaskToBacklogResult> = [];
    
    for (const task of tasks) {
      // Create issue and add to backlog
      const result = await this.createIssueAndAddToBacklog({
        projectId,
        repo,
        issueNumber: 0, // Will be auto-assigned
        title: task.title,
        body: task.body,
        labels: task.labels,
      });
      
      results.push(result);
      
      // Small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    return results;
  }

  /**
   * Move existing project item to backlog
   */
  async moveItemToBacklog(
    projectId: string,
    itemId: string
  ): Promise<void> {
    try {
      await githubCLI.setItemToBacklog(projectId, itemId);
      console.log(`✅ Moved item ${itemId} to backlog`);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to move item to backlog: ${errorMessage}`);
    }
  }

  /**
   * Get backlog items from project
   */
  async getBacklogItems(projectId: string): Promise<GitHubProjectItem[]> {
    try {
      const items = await githubCLI.listProjectItems(projectId);
      
      // Filter items in backlog status
      // Note: This requires checking the status field value
      const backlogItems: GitHubProjectItem[] = [];
      
      for (const item of items) {
        const statusField = item.fieldValues.find(fv => 
          fv.field.name.toLowerCase() === 'status' ||
          fv.field.name.toLowerCase() === 'state'
        );
        
        if (statusField && statusField.value) {
          const statusValue = statusField.value.toLowerCase();
          if (statusValue === 'backlog' || statusValue === 'todo') {
            backlogItems.push(item);
          }
        }
      }
      
      return backlogItems;
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to get backlog items: ${errorMessage}`);
    }
  }
}

// Export singleton instance
export const githubProjectBacklogService = new GitHubProjectBacklogService();
