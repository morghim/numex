/**
 * GitHub Project Backlog Service
 * Utilities for adding tasks to backlog on GitHub Projects
 */

import { githubCLI, GitHubProjectItem } from './github-cli.service.js';
import { execCommand } from '../utils/shell.js';
import { escapeShell } from '../utils/shell.js';

export interface StructuredTaskDetails {
  description?: string;
  acceptanceCriteria?: string[];
  requirements?: string;
  implementationNotes?: string;
  estimatedComplexity?: string;
  additionalContext?: string;
}

export interface AddTaskToBacklogOptions {
  projectId: string;
  issueNumber: number;
  repo: string;
  title?: string;
  body?: string;
  labels?: string[];
  // Structured task details (used to generate body if body is not provided)
  structuredDetails?: StructuredTaskDetails;
}

export interface AddTaskToBacklogResult {
  success: boolean;
  issueNumber: number;
  projectItemId?: string;
  error?: string;
}

export class GitHubProjectBacklogService {
  /**
   * Generate structured markdown body from task details
   */
  generateStructuredBody(details: StructuredTaskDetails): string {
    const sections: string[] = [];

    // Description section
    if (details.description) {
      sections.push('## Description\n');
      sections.push(details.description.trim());
      sections.push('');
    }

    // Acceptance Criteria section
    if (details.acceptanceCriteria && details.acceptanceCriteria.length > 0) {
      sections.push('## Acceptance Criteria\n');
      details.acceptanceCriteria.forEach(criterion => {
        if (criterion.trim()) {
          sections.push(`- [ ] ${criterion.trim()}`);
        }
      });
      sections.push('');
    }

    // Requirements section
    if (details.requirements) {
      sections.push('## Requirements\n');
      sections.push(details.requirements.trim());
      sections.push('');
    }

    // Implementation Notes section
    if (details.implementationNotes) {
      sections.push('## Implementation Notes\n');
      sections.push(details.implementationNotes.trim());
      sections.push('');
    }

    // Estimated Complexity section
    if (details.estimatedComplexity) {
      sections.push('## Estimated Complexity\n');
      sections.push(details.estimatedComplexity.trim());
      sections.push('');
    }

    // Additional Context section
    if (details.additionalContext) {
      sections.push('## Additional Context\n');
      sections.push(details.additionalContext.trim());
      sections.push('');
    }

    return sections.join('\n').trim();
  }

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
        
        // Generate body: use provided body, or generate from structured details, or empty
        let body = options.body;
        if (!body && options.structuredDetails) {
          body = this.generateStructuredBody(options.structuredDetails);
        }
        body = body || '';
        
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

      // Step 2: Get issue content ID (needed for adding to project)
      const issue = await githubCLI.getIssue(options.repo, issueNumber);
      
      // Step 3: Add issue to project
      console.log(`📋 Adding issue #${issueNumber} to project ${options.projectId}...`);
      const projectItem = await githubCLI.addIssueToProject(
        options.projectId,
        issue.number.toString()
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
      // Get issue
      const issue = await githubCLI.getIssue(repo, issueNumber);
      
      // Add to project
      console.log(`📋 Adding issue #${issueNumber} to project ${projectId}...`);
      const projectItem = await githubCLI.addIssueToProject(
        projectId,
        issue.number.toString()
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
