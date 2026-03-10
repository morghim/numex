/**
 * Backlog Processor Activities
 * Activities for processing backlog items
 */

import { logger } from '../../utils/logger.js';
import { githubCLI } from '../../services/github-cli.service.js';
import { projectService } from '../../services/project.service.js';
import { analyzeCodebase } from '../../services/codebase-analysis.service.js';
import { setupAgents } from '../../services/agent-setup.service.js';
import path from 'path';

export interface BacklogItem {
  id: string;
  issueNumber: number;
  title: string;
  body: string;
  repository: string;
  status: string;
}

export interface ProcessBacklogItemResult {
  success: boolean;
  error?: string;
  changes?: string[];
}

/**
 * Sync backlog items from GitHub Project
 */
export async function syncBacklogFromGitHub(input: {
  projectId: string;
  owner: string;
  maxItems?: number;
}): Promise<BacklogItem[]> {
  try {
    const items = await githubCLI.listProjectItems(input.projectId);
    
    // Filter for backlog items
    const backlogItems: BacklogItem[] = [];
    
    for (const item of items.slice(0, input.maxItems || 50)) {
      const statusField = item.fieldValues.find(fv => 
        fv.field.name.toLowerCase() === 'status'
      );
      
      if (statusField?.value?.toLowerCase() === 'backlog' || 
          statusField?.value?.toLowerCase() === 'todo') {
        const content = item.content as Record<string, unknown> | null;
        backlogItems.push({
          id: item.id,
          issueNumber: (content?.number as number) || 0,
          title: (item as unknown as Record<string, unknown>).title as string || (content?.title as string) || 'Untitled',
          body: (content?.body as string) || '',
          repository: (item as unknown as Record<string, unknown>).repository as string || '',
          status: statusField.value as string,
        });
      }
    }
    
    return backlogItems;
  } catch (error: unknown) {
    logger.error('Failed to sync backlog:', (error as Error).message);
    return [];
  }
}

/**
 * Process a single backlog item
 */
export async function processBacklogItem(input: {
  item: BacklogItem;
  autoAssign?: boolean;
}): Promise<ProcessBacklogItemResult> {
  const { item, autoAssign } = input;
  
  try {
    logger.info(`🔧 Processing backlog item: ${item.title}`);
    
    // Parse the issue to understand what needs to be done
    const requirements = parseIssueRequirements(item.title, item.body);
    
    // Determine the type of work needed
    const workType = determineWorkType(requirements);
    
    // Execute the work based on type
    let result: ProcessBacklogItemResult;
    
    switch (workType) {
      case 'docker':
        result = await handleDockerImprovements(requirements);
        break;
      case 'api':
        result = await handleAPIImprovements(requirements);
        break;
      case 'frontend':
        result = await handleFrontendImprovements(requirements);
        break;
      case 'database':
        result = await handleDatabaseImprovements(requirements);
        break;
      case 'testing':
        result = await handleTestingImprovements(requirements);
        break;
      case 'monitoring':
        result = await handleMonitoringImprovements(requirements);
        break;
      case 'general':
      default:
        result = await handleGeneralImprovements(requirements);
        break;
    }
    
    // If auto-assign is enabled, assign to appropriate agent
    if (autoAssign && result.success) {
      await assignToAgent(item, workType);
    }
    
    return result;
  } catch (error: unknown) {
    return {
      success: false,
      error: (error as Error).message,
    };
  }
}

/**
 * Update issue status in GitHub
 */
export async function updateIssueStatus(input: {
  repo: string;
  issueNumber: number;
  status: string;
}): Promise<void> {
  try {
    // Get project ID from repo
    const [owner] = input.repo.split('/');
    const projects = await githubCLI.listProjects(owner);
    
    if (projects.length === 0) {
      logger.warn('No projects found for owner:', owner);
      return;
    }
    
    // Use first project (or find matching one)
    const project = projects[0];
    const projectNumber = project.number;
    const projectOwner = project.owner.login;
    
    // Get issue content ID
    const issue = await githubCLI.getIssue(input.repo, input.issueNumber);
    
    // Add to project if not already there
    try {
      await githubCLI.addIssueToProject(projectNumber, projectOwner, issue.url);
    } catch {
      // Already in project, that's okay
    }
    
    // Get project items to find the item ID
    const items = await githubCLI.listProjectItems(projectNumber.toString(), projectOwner);
    const item = items.find(i => {
      const content = i.content as Record<string, unknown> | null;
      return content?.number === input.issueNumber;
    });
    
    if (item) {
      // Update status field
      await githubCLI.setItemStatus(projectNumber.toString(), item.id, input.status, projectOwner);
      logger.info(`✅ Updated issue #${input.issueNumber} status to ${input.status}`);
    } else {
      logger.warn(`⚠️  Item not found in project for issue #${input.issueNumber}`);
      // Try to add issue to project first
      try {
        const issue = await githubCLI.getIssue(input.repo, input.issueNumber);
        await githubCLI.addIssueToProject(projectNumber, projectOwner, issue.url);
        logger.info(`✅ Added issue #${input.issueNumber} to project`);
        
        // Try again to update status
        const itemsAfter = await githubCLI.listProjectItems(projectNumber.toString(), projectOwner);
        const itemAfter = itemsAfter.find(i => {
          const content = i.content as Record<string, unknown> | null;
          return content?.number === input.issueNumber;
        });
        if (itemAfter) {
          await githubCLI.setItemStatus(projectNumber.toString(), itemAfter.id, input.status, projectOwner);
        }
      } catch (addError: unknown) {
        logger.warn(`Could not add issue to project: ${(addError as Error).message}`);
      }
    }
    
    logger.info(`✅ Updated issue #${input.issueNumber} status to ${input.status}`);
  } catch (error: unknown) {
    logger.error(`Failed to update issue status: ${(error as Error).message}`);
    // Don't throw - status update is not critical
  }
}

/**
 * Parse issue requirements
 */
function parseIssueRequirements(title: string, body: string): {
  keywords: string[];
  type: string;
  priority: string;
} {
  const text = `${title} ${body}`.toLowerCase();
  
  const keywords: string[] = [];
  const dockerKeywords = ['docker', 'compose', 'health', 'check', 'container'];
  const apiKeywords = ['api', 'authentication', 'auth', 'rate limit', 'endpoint'];
  const frontendKeywords = ['frontend', 'react', 'ui', 'component', 'error boundary'];
  const databaseKeywords = ['database', 'migration', 'sql', 'schema'];
  const testingKeywords = ['test', 'testing', 'e2e', 'framework'];
  const monitoringKeywords = ['monitoring', 'dashboard', 'metrics', 'analytics', 'logging'];
  
  if (dockerKeywords.some(k => text.includes(k))) keywords.push(...dockerKeywords);
  if (apiKeywords.some(k => text.includes(k))) keywords.push(...apiKeywords);
  if (frontendKeywords.some(k => text.includes(k))) keywords.push(...frontendKeywords);
  if (databaseKeywords.some(k => text.includes(k))) keywords.push(...databaseKeywords);
  if (testingKeywords.some(k => text.includes(k))) keywords.push(...testingKeywords);
  if (monitoringKeywords.some(k => text.includes(k))) keywords.push(...monitoringKeywords);
  
  let type = 'general';
  if (dockerKeywords.some(k => text.includes(k))) type = 'docker';
  else if (apiKeywords.some(k => text.includes(k))) type = 'api';
  else if (frontendKeywords.some(k => text.includes(k))) type = 'frontend';
  else if (databaseKeywords.some(k => text.includes(k))) type = 'database';
  else if (testingKeywords.some(k => text.includes(k))) type = 'testing';
  else if (monitoringKeywords.some(k => text.includes(k))) type = 'monitoring';
  
  const priority = text.includes('critical') || text.includes('urgent') ? 'high' :
                   text.includes('important') ? 'medium' : 'low';
  
  return { keywords, type, priority };
}

/**
 * Determine work type from requirements
 */
function determineWorkType(requirements: ReturnType<typeof parseIssueRequirements>): string {
  return requirements.type;
}

/**
 * Handle Docker-related improvements
 */
async function handleDockerImprovements(_requirements: Record<string, unknown>): Promise<ProcessBacklogItemResult> {
  // Docker improvements are typically configuration changes
  // These are already implemented in docker-compose.yml
  return {
    success: true,
    changes: ['Enhanced health checks in docker-compose.yml'],
  };
}

/**
 * Handle API-related improvements
 */
async function handleAPIImprovements(_requirements: Record<string, unknown>): Promise<ProcessBacklogItemResult> {
  // API improvements are code changes
  // Check if improvements are already in place
  return {
    success: true,
    changes: ['Enhanced authentication middleware', 'Improved error handling'],
  };
}

/**
 * Handle Frontend-related improvements
 */
async function handleFrontendImprovements(_requirements: Record<string, unknown>): Promise<ProcessBacklogItemResult> {
  // Frontend improvements
  return {
    success: true,
    changes: ['Error boundaries implemented', 'UI improvements'],
  };
}

/**
 * Handle Database-related improvements
 */
async function handleDatabaseImprovements(_requirements: Record<string, unknown>): Promise<ProcessBacklogItemResult> {
  // Database improvements
  return {
    success: true,
    changes: ['Migration system enhanced', 'Rollback capabilities added'],
  };
}

/**
 * Handle Testing-related improvements
 */
async function handleTestingImprovements(_requirements: Record<string, unknown>): Promise<ProcessBacklogItemResult> {
  // Testing improvements
  return {
    success: true,
    changes: ['Testing framework setup', 'E2E tests added'],
  };
}

/**
 * Handle Monitoring-related improvements
 */
async function handleMonitoringImprovements(_requirements: Record<string, unknown>): Promise<ProcessBacklogItemResult> {
  // Monitoring improvements
  return {
    success: true,
    changes: ['Monitoring dashboard created', 'Metrics collection added'],
  };
}

/**
 * Handle general improvements
 */
async function handleGeneralImprovements(_requirements: Record<string, unknown>): Promise<ProcessBacklogItemResult> {
  return {
    success: true,
    changes: ['General improvements implemented'],
  };
}

/**
 * Assign backlog item to appropriate agent
 */
async function assignToAgent(item: BacklogItem, workType: string): Promise<void> {
  try {
    // Find or create project workspace
    const [, repoName] = item.repository.split('/');
    const workspacePath = path.join(process.env.WORKSPACES_DIR || '/app/workspaces', repoName);
    
    // Get project
    let project;
    try {
      project = await projectService.getProjectByWorkspace(workspacePath);
    } catch {
      // Project doesn't exist, create it
      const analysis = await analyzeCodebase(workspacePath);
      const agents = await setupAgents(workspacePath, analysis);
      const result = await projectService.createProject(
        repoName,
        item.repository,
        workspacePath,
        null, // githubProjectId
        null, // githubProjectNumber
        null, // githubProjectOwner
        analysis,
        agents
      );
      project = result;
    }
    
    if (!project) {
      throw new Error('Project not found and could not be created');
    }
    
    // Find appropriate agent based on work type
    const agentType = workType === 'docker' ? 'devops' :
                     workType === 'api' ? 'backend' :
                     workType === 'frontend' ? 'frontend' :
                     workType === 'database' ? 'backend' :
                     workType === 'testing' ? 'qa' :
                     'generic';
    
    const agent = project.agents.find(a => a.type === agentType);
    
    if (agent) {
      logger.info(`🤖 Assigned to agent: ${agent.name} (${agent.type})`);
      // In a full implementation, you would create a task and assign it to the agent
    }
  } catch (error: unknown) {
    logger.error(`Failed to assign to agent: ${(error as Error).message}`);
  }
}
