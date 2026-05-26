/**
 * GitHub Project Backlog Service
 * Utilities for adding tasks to backlog on GitHub Projects
 */

import { githubCLI, GitHubProjectItem } from './github-cli.service.js';
import { logger } from '../utils/logger.js';
import { execCommand } from '../utils/shell.js';
import { escapeShell } from '../utils/shell.js';

export interface AddTaskToBacklogOptions {
  projectNumber: number;
  projectOwner: string;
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
        logger.info(`ℹ️  Issue #${issueNumber} already exists`);
      } catch {
        // Issue doesn't exist, create it
        logger.info(`📝 Creating issue #${issueNumber}...`);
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
        logger.info(`✅ Created issue #${issueNumber}`);
      }

      // Step 2: Get issue content ID and URL (needed for adding to project)
      const issue = await githubCLI.getIssue(options.repo, issueNumber);
      
      // Step 3: Add issue to project using project number and owner
      logger.info(`📋 Adding issue #${issueNumber} to project ${options.projectNumber}...`);
      let projectItem: GitHubProjectItem | undefined;
      
      try {
        projectItem = await githubCLI.addIssueToProject(
          options.projectNumber,
          options.projectOwner,
          issue.url // Pass issue URL to use --url flag
        );
      } catch (addError: any) {
        const errorMsg = addError.message?.toLowerCase() || '';
        // Item may have been added but not yet visible in the API (eventual consistency)
        if (errorMsg.includes('not yet visible in the api') || errorMsg.includes('failed to find added item')) {
          logger.warn(
            `⚠️  Issue #${issueNumber} was added to project but could not be found in the list yet. ` +
            `Continuing so comments can be posted; you may need to move the item to backlog in the project board.`
          );
          projectItem = undefined;
        } else if (errorMsg.includes('already') || errorMsg.includes('duplicate')) {
          logger.info(`ℹ️  Issue may already be in project, attempting to find it...`);
          const items = await githubCLI.listProjectItems(
            options.projectNumber.toString(),
            options.projectOwner
          );
          const existingItem = items.find(item =>
            item.content?.url === issue.url ||
            item.content?.number === issueNumber
          );
          if (existingItem) {
            projectItem = existingItem;
            logger.info(`✅ Found existing item in project`);
          } else {
            throw addError;
          }
        } else {
          throw addError;
        }
      }

      // Step 4: Set item to backlog (only when we have the project item ID)
      if (projectItem) {
        logger.info(`📥 Setting item to backlog...`);
        try {
          await githubCLI.setItemToBacklog(
            options.projectNumber.toString(),
            projectItem.id,
            undefined,
            undefined,
            options.projectOwner
          );
          logger.info(`✅ Successfully added issue #${issueNumber} to backlog`);
        } catch (backlogError: any) {
          logger.warn(`⚠️  Issue added to project but failed to set to backlog: ${backlogError.message}`);
          logger.info(`✅ Issue #${issueNumber} added to project (status may need manual update)`);
        }
      }

      return {
        success: true,
        issueNumber,
        projectItemId: projectItem?.id,
      };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error(`❌ Failed to add task to backlog: ${errorMessage}`);
      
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
    projectNumber: number,
    projectOwner: string,
    repo: string,
    issueNumber: number
  ): Promise<AddTaskToBacklogResult> {
    try {
      // Get issue details to get URL
      const issue = await githubCLI.getIssue(repo, issueNumber);
      
      // Add to project using project number and owner
      logger.info(`📋 Adding issue #${issueNumber} to project ${projectNumber}...`);
      const projectItem = await githubCLI.addIssueToProject(
        projectNumber,
        projectOwner,
        issue.url // Pass issue URL to use --url flag
      );
      
      // Set to backlog
      logger.info(`📥 Setting item to backlog...`);
      await githubCLI.setItemToBacklog(
        projectNumber.toString(),
        projectItem.id,
        undefined,
        undefined,
        projectOwner
      );
      
      logger.info(`✅ Successfully added issue #${issueNumber} to backlog`);
      
      return {
        success: true,
        issueNumber,
        projectItemId: projectItem.id,
      };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error(`❌ Failed to add issue to backlog: ${errorMessage}`);
      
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
    projectNumber: number,
    projectOwner: string,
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
        projectNumber,
        projectOwner,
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
    projectNumber: number,
    projectOwner: string,
    itemId: string
  ): Promise<void> {
    try {
      await githubCLI.setItemToBacklog(projectNumber.toString(), itemId, undefined, undefined, projectOwner);
      logger.info(`✅ Moved item ${itemId} to backlog`);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const err = new Error(`Failed to move item to backlog: ${errorMessage}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
    }
  }

  /**
   * Get backlog items from project
   */
  async getBacklogItems(projectNumber: number, projectOwner: string): Promise<GitHubProjectItem[]> {
    try {
      const items = await githubCLI.listProjectItems(projectNumber.toString(), projectOwner);
      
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
      const err = new Error(`Failed to get backlog items: ${errorMessage}`);
      (err as Error & { cause?: unknown }).cause = error;
      throw err;
    }
  }
}

// Export singleton instance
export const githubProjectBacklogService = new GitHubProjectBacklogService();
