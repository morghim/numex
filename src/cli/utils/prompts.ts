/**
 * CLI Prompt Utilities
 * Interactive prompts for CLI commands
 */

import inquirer from 'inquirer';
import { promises as fs } from 'fs';
import * as path from 'path';
import { config } from '../../config/index.js';

/**
 * Discover all workspace paths (same logic as selectProject, no prompt).
 * Returns paths that have .opencode/database.db.
 */
export async function listAllWorkspacePaths(): Promise<string[]> {
  const workspacesDir = config.workspacesDir;
  const commonPaths = [
    workspacesDir,
    './workspaces',
    '../workspaces',
    process.cwd(),
  ].filter(Boolean) as string[];

  const seen = new Set<string>();
  const projects: string[] = [];

  for (const basePath of commonPaths) {
    try {
      const resolved = path.resolve(basePath);
      const entries = await fs.readdir(resolved, { withFileTypes: true });

      for (const entry of entries) {
        if (entry.isDirectory()) {
          const projectPath = path.join(resolved, entry.name);
          const normalized = path.normalize(projectPath);
          if (seen.has(normalized)) continue;
          seen.add(normalized);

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

  return projects;
}

/**
 * Prompt for project selection
 */
export async function selectProject(workspacePath?: string): Promise<string | null> {
  if (workspacePath) {
    return workspacePath;
  }

  const projects = await listAllWorkspacePaths();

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
