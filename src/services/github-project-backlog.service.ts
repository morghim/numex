/**
 * GitHub Project Backlog Service
 * Utilities for adding tasks to backlog on GitHub Projects
 */

import { githubCLI, GitHubProjectItem } from './github-cli.service.js';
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
  // Structured task details
  description?: string;
  acceptanceCriteria?: string[];
  requirements?: string;
  implementationNotes?: string;
  complexity?: string;
}

export interface AddTaskToBacklogResult {
  success: boolean;
  issueNumber: number;
  projectItemId?: string;
  error?: string;
}

/**
 * Generate structured markdown body from task details
 */
function generateStructuredBody(options: AddTaskToBacklogOptions): string {
  // Normalize empty strings to undefined for consistent handling
  const description = options.description?.trim() || undefined;
  const body = options.body?.trim() || undefined;
  const requirements = options.requirements?.trim() || undefined;
  const implementationNotes = options.implementationNotes?.trim() || undefined;
  const complexity = options.complexity?.trim() || undefined;
  const acceptanceCriteria = options.acceptanceCriteria?.filter(c => c?.trim()).length > 0 
    ? options.acceptanceCriteria.filter(c => c?.trim())
    : undefined;

  // If body is explicitly provided without structured fields, use it as-is (backward compatibility)
  if (body && !description && !acceptanceCriteria && !requirements && !implementationNotes && !complexity) {
    return body;
  }

  const sections: string[] = [];

  // Description section - prefer description over body
  if (description) {
    sections.push(`## Description\n\n${description}`);
  } else if (body) {
    sections.push(`## Description\n\n${body}`);
  }

  // Acceptance Criteria section
  if (acceptanceCriteria && acceptanceCriteria.length > 0) {
    const criteriaList = acceptanceCriteria
      .map(criteria => criteria.trim())
      .filter(c => c.length > 0)
      .map(criteria => `- [ ] ${criteria}`);
    
    if (criteriaList.length > 0) {
      sections.push(`## Acceptance Criteria\n\n${criteriaList.join('\n')}`);
    }
  }

  // Requirements section
  if (requirements) {
    sections.push(`## Requirements\n\n${requirements}`);
  }

  // Implementation Notes section
  if (implementationNotes) {
    sections.push(`## Implementation Notes\n\n${implementationNotes}`);
  }

  // Complexity/Effort section
  if (complexity) {
    sections.push(`## Estimated Complexity\n\n${complexity}`);
  }

  // Additional Context (if body was provided alongside structured fields and differs from description)
  if (body && description && body !== description) {
    sections.push(`## Additional Context\n\n${body}`);
  } else if (body && !description && (acceptanceCriteria || requirements || implementationNotes || complexity)) {
    // If body was provided but no description, and we have structured fields, body goes to Additional Context
    sections.push(`## Additional Context\n\n${body}`);
  }

  return sections.length > 0 ? sections.join('\n\n') : '';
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
        const body = generateStructuredBody(options);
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
      
      // Step 3: Add issue to project using project number and owner
      console.log(`📋 Adding issue #${issueNumber} to project ${options.projectNumber}...`);
      let projectItem: GitHubProjectItem;
      
      try {
        projectItem = await githubCLI.addIssueToProject(
          options.projectNumber,
          options.projectOwner,
          issue.url // Pass issue URL to use --url flag
        );
      } catch (addError: any) {
        // Check if issue might already be in project
        const errorMsg = addError.message?.toLowerCase() || '';
        if (errorMsg.includes('already') || errorMsg.includes('duplicate')) {
          console.log(`ℹ️  Issue may already be in project, attempting to find it...`);
          // Try to find the item in the project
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
            console.log(`✅ Found existing item in project`);
          } else {
            throw addError;
          }
        } else {
          throw addError;
        }
      }
      
      // Step 4: Set item to backlog
      console.log(`📥 Setting item to backlog...`);
      try {
        await githubCLI.setItemToBacklog(
          options.projectNumber.toString(),
          projectItem.id
        );
        console.log(`✅ Successfully added issue #${issueNumber} to backlog`);
      } catch (backlogError: any) {
        // If setting to backlog fails, the item is still added to project
        console.warn(`⚠️  Issue added to project but failed to set to backlog: ${backlogError.message}`);
        console.log(`✅ Issue #${issueNumber} added to project (status may need manual update)`);
      }
      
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
    projectNumber: number,
    projectOwner: string,
    repo: string,
    issueNumber: number
  ): Promise<AddTaskToBacklogResult> {
    try {
      // Get issue details to get URL
      const issue = await githubCLI.getIssue(repo, issueNumber);
      
      // Add to project using project number and owner
      console.log(`📋 Adding issue #${issueNumber} to project ${projectNumber}...`);
      const projectItem = await githubCLI.addIssueToProject(
        projectNumber,
        projectOwner,
        issue.url // Pass issue URL to use --url flag
      );
      
      // Set to backlog
      console.log(`📥 Setting item to backlog...`);
      await githubCLI.setItemToBacklog(
        projectNumber.toString(),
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
      await githubCLI.setItemToBacklog(projectNumber.toString(), itemId);
      console.log(`✅ Moved item ${itemId} to backlog`);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to move item to backlog: ${errorMessage}`);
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
      throw new Error(`Failed to get backlog items: ${errorMessage}`);
    }
  }
}

// Export singleton instance
export const githubProjectBacklogService = new GitHubProjectBacklogService();
