/**
 * PR & Commit Message Builder
 * Generates rich, structured PR descriptions and smart commit messages
 * using issue details, agent summaries, test results, and changed files.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface IssueContext {
  number: number;
  title: string;
  body?: string;
  url?: string;
}

export interface AgentContext {
  name: string;
  type: string;
  responseSummary?: string;
}

export interface TestResult {
  ran: boolean;
  buildPassed?: boolean;
  testsPassed?: boolean;
  lintPassed?: boolean;
  buildOutput?: string;
  testOutput?: string;
}

export interface TodoStatus {
  total: number;
  completed: number;
  pending: number;
}

export interface PRBodyOptions {
  repo: string;
  issue: IssueContext;
  agent?: AgentContext;
  changedFiles?: string[];
  testResult?: TestResult;
  todoStatus?: TodoStatus;
  triggerCommand?: string;
  isAutomatic?: boolean;
}

export interface CommitMessageOptions {
  issue?: IssueContext;
  triggerCommand?: string;
  changedFiles?: string[];
  agentSummary?: string;
  taskTitle?: string;
  fallbackMessage?: string;
}

// ---------------------------------------------------------------------------
// Conventional Commit Type Detection
// ---------------------------------------------------------------------------

/**
 * Detect the conventional commit type from a task title, trigger command,
 * or changed file paths.
 */
export function detectCommitType(options: {
  taskTitle?: string;
  triggerCommand?: string;
  changedFiles?: string[];
}): string {
  const { taskTitle, triggerCommand, changedFiles } = options;
  const title = (taskTitle || '').toLowerCase();

  // Command-based detection
  if (triggerCommand === '/fix' || triggerCommand === '/build-and-fix') return 'fix';
  if (triggerCommand === '/refactor') return 'refactor';
  if (triggerCommand === '/security') return 'fix';
  if (triggerCommand === '/lint') return 'style';

  // Title-based detection
  if (/\b(fix|bug|crash|error|broken|issue|regression|patch)\b/.test(title)) return 'fix';
  if (/\b(refactor|clean|simplif|restructur|reorganiz)\b/.test(title)) return 'refactor';
  if (/\b(test|spec|coverage)\b/.test(title)) return 'test';
  if (/\b(doc|readme|comment|jsdoc)\b/.test(title)) return 'docs';
  if (/\b(style|lint|format|prettier|eslint)\b/.test(title)) return 'style';
  if (/\b(perf|optimi|speed|fast|slow|cache)\b/.test(title)) return 'perf';
  if (/\b(ci|cd|deploy|pipeline|workflow|docker|github.action)\b/.test(title)) return 'ci';
  if (/\b(build|webpack|vite|tsconfig|rollup|esbuild)\b/.test(title)) return 'build';
  if (/\b(chore|bump|updat.*dep|upgrade)\b/.test(title)) return 'chore';

  // File-path-based detection (fallback)
  if (changedFiles?.length) {
    const paths = changedFiles.join(' ').toLowerCase();
    if (/\.(test|spec)\.(ts|js|tsx|jsx)/.test(paths)) return 'test';
    if (/\.md$/.test(paths) && changedFiles.every((f) => f.endsWith('.md'))) return 'docs';
    if (/dockerfile|\.github\/workflows|\.ci/.test(paths)) return 'ci';
  }

  return 'feat';
}

// ---------------------------------------------------------------------------
// Commit Scope Extraction
// ---------------------------------------------------------------------------

/**
 * Extract a short scope from changed files (e.g., "auth", "api", "db").
 */
export function extractScope(changedFiles?: string[]): string | null {
  if (!changedFiles || changedFiles.length === 0) return null;

  // Common directory-to-scope mappings
  const scopeMap: Record<string, string> = {
    'src/api': 'api',
    'src/services': 'services',
    'src/database': 'db',
    'src/temporal': 'workflows',
    'src/cli': 'cli',
    'src/webhook': 'webhook',
    'src/utils': 'utils',
    'src/config': 'config',
    'src/middleware': 'middleware',
  };

  // Find the most common directory prefix among changed files
  const dirCounts = new Map<string, number>();
  for (const file of changedFiles) {
    for (const [prefix, scope] of Object.entries(scopeMap)) {
      if (file.startsWith(prefix)) {
        dirCounts.set(scope, (dirCounts.get(scope) || 0) + 1);
        break;
      }
    }
  }

  if (dirCounts.size === 0) return null;
  if (dirCounts.size === 1) return Array.from(dirCounts.keys())[0] ?? null;

  // Return the most common scope
  let maxCount = 0;
  let maxScope: string | null = null;
  dirCounts.forEach((count, scope) => {
    if (count > maxCount) {
      maxCount = count;
      maxScope = scope;
    }
  });
  return maxScope;
}

// ---------------------------------------------------------------------------
// Smart Commit Message
// ---------------------------------------------------------------------------

/**
 * Generate a smart conventional commit message.
 *
 * Format: `type(scope): subject\n\nbody\n\nFixes #N`
 */
export function buildSmartCommitMessage(options: CommitMessageOptions): string {
  const { issue, triggerCommand, changedFiles, agentSummary, taskTitle, fallbackMessage } = options;

  const type = detectCommitType({
    taskTitle: taskTitle || issue?.title,
    triggerCommand,
    changedFiles,
  });

  const scope = extractScope(changedFiles);
  const scopeStr = scope ? `(${scope})` : '';

  // Subject line — prefer task title, then issue title, then fallback
  let subject = taskTitle || issue?.title || fallbackMessage || 'update';
  // Clean and truncate subject (max 72 chars for git convention)
  subject = subject
    .replace(/^(fix|feat|refactor|test|docs|style|perf|ci|build|chore)[\s:]+/i, '') // remove duplicate type prefix
    .replace(/\s+/g, ' ')
    .trim();
  if (subject.length > 65) {
    subject = subject.substring(0, 62) + '...';
  }
  // Lowercase first character for conventional commit style
  subject = subject.charAt(0).toLowerCase() + subject.slice(1);

  const header = `${type}${scopeStr}: ${subject}`;

  // Body — include agent summary if available
  const bodyParts: string[] = [];
  if (agentSummary) {
    // Extract first meaningful sentence(s) from agent response
    const summary = extractAgentSummary(agentSummary, 200);
    if (summary) {
      bodyParts.push(summary);
    }
  }
  if (changedFiles && changedFiles.length > 0 && changedFiles.length <= 8) {
    bodyParts.push(`Files: ${changedFiles.join(', ')}`);
  } else if (changedFiles && changedFiles.length > 8) {
    bodyParts.push(`Files changed: ${changedFiles.length}`);
  }

  // Footer — issue reference with closing keyword
  const footerParts: string[] = [];
  if (issue) {
    const keyword = type === 'fix' ? 'Fixes' : 'Refs';
    footerParts.push(`${keyword} #${issue.number}`);
  }

  // Assemble
  const parts = [header];
  if (bodyParts.length > 0) {
    parts.push('', bodyParts.join('\n'));
  }
  if (footerParts.length > 0) {
    parts.push('', footerParts.join('\n'));
  }

  return parts.join('\n');
}

// ---------------------------------------------------------------------------
// Rich PR Body
// ---------------------------------------------------------------------------

/**
 * Generate a rich, structured PR body with issue context, agent summary,
 * test results, changed files, and todo status.
 */
export function buildRichPRBody(options: PRBodyOptions): string {
  const { issue, agent, changedFiles, testResult, todoStatus, triggerCommand, isAutomatic } = options;

  const sections: string[] = [];

  // Header
  const closeKeyword = triggerCommand === '/fix' ? 'Fixes' : 'Closes';
  sections.push(`## Summary`);
  sections.push('');
  sections.push(`${closeKeyword} #${issue.number}`);
  sections.push('');

  // Issue context
  if (issue.title) {
    sections.push(`**Issue:** ${issue.title}`);
  }
  if (issue.body) {
    const excerpt = truncateIssueBody(issue.body, 500);
    if (excerpt) {
      sections.push('');
      sections.push('<details>');
      sections.push('<summary>Issue Description</summary>');
      sections.push('');
      sections.push(excerpt);
      sections.push('');
      sections.push('</details>');
    }
  }

  // Agent info
  if (agent) {
    sections.push('');
    sections.push(`### Agent`);
    sections.push('');
    sections.push(`- **Name:** ${agent.name}`);
    sections.push(`- **Type:** ${agent.type}`);
    if (triggerCommand) {
      sections.push(`- **Trigger:** \`${triggerCommand}\``);
    }
  }

  // What changed (agent summary)
  if (agent?.responseSummary) {
    const summary = extractAgentSummary(agent.responseSummary, 800);
    if (summary) {
      sections.push('');
      sections.push(`### What Changed`);
      sections.push('');
      sections.push(summary);
    }
  }

  // Test results
  if (testResult) {
    sections.push('');
    sections.push(`### Testing`);
    sections.push('');
    if (!testResult.ran) {
      sections.push('- Tests: _not run_');
    } else {
      if (testResult.buildPassed !== undefined) {
        sections.push(`- Build: ${testResult.buildPassed ? '✅ passed' : '❌ failed'}`);
      }
      if (testResult.lintPassed !== undefined) {
        sections.push(`- Lint: ${testResult.lintPassed ? '✅ passed' : '❌ failed'}`);
      }
      if (testResult.testsPassed !== undefined) {
        sections.push(`- Tests: ${testResult.testsPassed ? '✅ passed' : '❌ failed'}`);
      }
      if (
        testResult.buildPassed === undefined &&
        testResult.testsPassed === undefined &&
        testResult.lintPassed === undefined
      ) {
        sections.push('- Checks: ✅ ran successfully');
      }
    }
  }

  // Todo status
  if (todoStatus && todoStatus.total > 0) {
    sections.push('');
    sections.push(`### Task Progress`);
    sections.push('');
    const pct = Math.round((todoStatus.completed / todoStatus.total) * 100);
    sections.push(`- Completed: ${todoStatus.completed}/${todoStatus.total} (${pct}%)`);
    if (todoStatus.pending > 0) {
      sections.push(`- Pending: ${todoStatus.pending}`);
    }
  }

  // Changed files
  if (changedFiles && changedFiles.length > 0) {
    sections.push('');
    sections.push(`### Changed Files (${changedFiles.length})`);
    sections.push('');
    if (changedFiles.length <= 20) {
      for (const f of changedFiles) {
        sections.push(`- \`${f.trim()}\``);
      }
    } else {
      // Show top 15 + summary for large changesets
      for (const f of changedFiles.slice(0, 15)) {
        sections.push(`- \`${f.trim()}\``);
      }
      sections.push(`- _...and ${changedFiles.length - 15} more files_`);
    }
  }

  // Footer
  sections.push('');
  sections.push('---');
  sections.push('');
  if (isAutomatic !== false) {
    sections.push('> _This PR was created automatically by the OpenCode GitHub Bridge. Please review and mark as ready when appropriate._');
  }

  return sections.join('\n');
}

// ---------------------------------------------------------------------------
// PR Title
// ---------------------------------------------------------------------------

/**
 * Generate a structured PR title.
 */
export function buildPRTitle(options: {
  issue: IssueContext;
  agentType?: string;
  triggerCommand?: string;
  isDraft?: boolean;
}): string {
  const { issue, agentType, triggerCommand, isDraft } = options;
  const prefix = isDraft !== false ? '[Draft]' : '';
  const type = detectCommitType({
    taskTitle: issue.title,
    triggerCommand,
  });

  // Use issue title directly if it's clean
  let title = issue.title;
  if (title.length > 60) {
    title = title.substring(0, 57) + '...';
  }

  const parts = [prefix, `${type}:`, title].filter(Boolean);
  if (agentType && agentType !== 'unknown') {
    parts.push(`(${agentType})`);
  }

  return parts.join(' ');
}

// ---------------------------------------------------------------------------
// PR Labels
// ---------------------------------------------------------------------------

/**
 * Determine appropriate labels for a PR based on context.
 */
export function determinePRLabels(options: {
  triggerCommand?: string;
  taskTitle?: string;
  changedFiles?: string[];
}): string[] {
  const labels: string[] = ['automated'];
  const type = detectCommitType(options);

  const typeToLabel: Record<string, string> = {
    fix: 'bug',
    feat: 'enhancement',
    refactor: 'refactor',
    test: 'testing',
    docs: 'documentation',
    perf: 'performance',
    style: 'style',
    ci: 'ci/cd',
    build: 'build',
  };

  const label = typeToLabel[type];
  if (label) labels.push(label);

  // Command-specific labels
  if (options.triggerCommand === '/security') labels.push('security');
  if (options.triggerCommand === '/build-and-fix') labels.push('build-fix');

  return labels;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Extract a meaningful summary from agent response text.
 * Strips markdown noise, code blocks, and truncates to maxLen.
 */
function extractAgentSummary(text: string, maxLen: number): string {
  if (!text) return '';

  // Remove code blocks
  let cleaned = text.replace(/```[\s\S]*?```/g, '');
  // Remove HTML comments
  cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, '');
  // Remove repeated newlines
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n');
  // Trim
  cleaned = cleaned.trim();

  if (cleaned.length === 0) return '';

  // Try to extract the first paragraph or first N sentences
  const paragraphs = cleaned.split(/\n\n+/);
  let result = '';
  for (const p of paragraphs) {
    const trimmed = p.trim();
    if (!trimmed) continue;
    // Skip lines that are just headers or bullets with no content
    if (/^#+\s*$/.test(trimmed)) continue;
    result += (result ? '\n\n' : '') + trimmed;
    if (result.length >= maxLen) break;
  }

  if (result.length > maxLen) {
    result = result.substring(0, maxLen - 3) + '...';
  }

  return result;
}

/**
 * Truncate issue body preserving sentence boundaries where possible.
 */
function truncateIssueBody(body: string, maxLen: number): string {
  if (!body) return '';
  const cleaned = body.trim();
  if (cleaned.length <= maxLen) return cleaned;

  // Try to cut at a sentence boundary
  const cutPoint = cleaned.lastIndexOf('.', maxLen);
  if (cutPoint > maxLen * 0.5) {
    return cleaned.substring(0, cutPoint + 1);
  }
  return cleaned.substring(0, maxLen - 3) + '...';
}
