/**
 * CLI Prompt Utilities
 * Interactive prompts for CLI commands
 */

import inquirer from 'inquirer';
import { promises as fs } from 'fs';
import * as path from 'path';
import { config } from '../../config/index.js';

/**
 * Prompt for project selection
 */
export async function selectProject(workspacePath?: string): Promise<string | null> {
  if (workspacePath) {
    return workspacePath;
  }

  // Try to find projects in common locations
  // Use WORKSPACES_DIR from config if available
  const workspacesDir = config.workspacesDir;
  const commonPaths = [
    workspacesDir, // Use configured workspaces directory first
    './workspaces',
    '../workspaces',
    process.cwd(),
  ].filter(Boolean); // Remove undefined values

  const projects: string[] = [];

  for (const basePath of commonPaths) {
    try {
      const workspacesDir = path.resolve(basePath);
      const entries = await fs.readdir(workspacesDir, { withFileTypes: true });
      
      for (const entry of entries) {
        if (entry.isDirectory()) {
          const projectPath = path.join(workspacesDir, entry.name);
          const opencodeDir = path.join(projectPath, '.opencode');
          try {
            await fs.access(path.join(opencodeDir, 'database.db'));
            projects.push(projectPath);
          } catch {
            // Not a valid project
          }
        }
      }
    } catch {
      // Directory doesn't exist, continue
    }
  }

  if (projects.length === 0) {
    console.log('No projects found. Please run: npm run init');
    return null;
  }

  const { selectedProject } = await inquirer.prompt([
    {
      type: 'list',
      name: 'selectedProject',
      message: 'Select project:',
      choices: projects.map((p) => ({
        name: path.basename(p),
        value: p,
      })),
    },
  ]);

  return selectedProject;
}

/**
 * Prompt for task selection
 */
export async function selectTask(workspacePath: string, tasks: unknown[]): Promise<string | null> {
  if (tasks.length === 0) {
    console.log('No tasks found');
    return null;
  }

  const { selectedTask } = await inquirer.prompt([
    {
      type: 'list',
      name: 'selectedTask',
      message: 'Select task:',
      choices: (tasks as { id: string; title?: string; state?: string }[]).map((t) => ({
        name: `${t.id} - ${t.title} (${t.state})`,
        value: t.id,
      })),
    },
  ]);

  return selectedTask;
}

/**
 * Prompt for agent selection
 */
export async function selectAgent(workspacePath: string, agents: { id: string; name?: string; type?: string }[]): Promise<string | null> {
  if (agents.length === 0) {
    console.log('No agents found');
    return null;
  }

  const { selectedAgent } = await inquirer.prompt([
    {
      type: 'list',
      name: 'selectedAgent',
      message: 'Select agent:',
      choices: agents.map((a) => ({
        name: `${a.name} (${a.type})`,
        value: a.id,
      })),
    },
  ]);

  return selectedAgent;
}

/**
 * Prompt for state selection
 */
export async function selectState(currentState?: string): Promise<string> {
  const states = ['backlog', 'ready', 'in_progress', 'testing', 'done', 'blocked', 'review'];
  
  const { selectedState } = await inquirer.prompt([
    {
      type: 'list',
      name: 'selectedState',
      message: 'Select new state:',
      default: currentState,
      choices: states.map((s) => ({
        name: s,
        value: s,
      })),
    },
  ]);

  return selectedState;
}
