/**
 * PR body and completion heuristic (pure helpers)
 */

/**
 * Generate PR body with issue link and changed files
 */
export function generatePRBody(issueNum: number, changedFiles: string[]): string {
  const validFiles = changedFiles.filter((f) => f && f.trim().length > 0);

  const filesList =
    validFiles.length > 0
      ? `\n\n### Changed Files (${validFiles.length}):\n${validFiles.map((f) => `- \`${f.trim()}\``).join('\n')}`
      : '\n\n### Changed Files:\n*No file changes detected.*';

  return `## Description\n\nThis pull request addresses issue #${issueNum}.\n\n**Note:** This is a draft PR created automatically. Please review and mark as ready when appropriate.${filesList}\n\n---\n\n*This PR was created automatically by the OpenCode GitHub Bridge.*`;
}

/**
 * Check if agent response indicates work completion / PR request
 */
export function shouldCreatePR(responseText: string, userComment?: string): boolean {
  const text = (responseText + ' ' + (userComment || '')).toLowerCase();

  const completionKeywords = [
    'create pull request',
    'create pr',
    'open pull request',
    'open pr',
    'draft pull request',
    'draft pr',
    'ready for review',
    'work is complete',
    'task is done',
    'finished',
    'completed',
    'done',
    'create a pr',
    'make a pr',
    'submit pr',
  ];

  return completionKeywords.some((keyword) => text.includes(keyword));
}
