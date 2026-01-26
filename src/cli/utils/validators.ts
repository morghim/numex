/**
 * CLI Validators
 * Input validation for CLI commands
 */

export function validateProjectName(name: string): boolean {
  return /^[a-zA-Z0-9_-]+$/.test(name);
}

export function validateGitHubRepo(repo: string): boolean {
  return /^[\w.-]+\/[\w.-]+$/.test(repo);
}

export function validateWorkspacePath(path: string): boolean {
  return path.length > 0 && !path.includes('..');
}

export function validateTaskId(id: string): boolean {
  return id.startsWith('task-') && id.length > 5;
}

export function validateAgentType(type: string): boolean {
  const validTypes = ['orchestrator', 'backend', 'frontend', 'qa', 'devops', 'generic'];
  return validTypes.includes(type);
}

export function validateState(state: string): boolean {
  const validStates = ['backlog', 'ready', 'in_progress', 'testing', 'done', 'blocked', 'review'];
  // Accept both lowercase and uppercase
  return validStates.includes(state.toLowerCase());
}
