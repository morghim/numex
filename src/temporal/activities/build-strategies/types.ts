/**
 * Build strategy types for multi-manager and multi-language support.
 * Strategy pattern: each ecosystem (Node/yarn|pnpm|npm, PHP, Flutter, Make) implements BuildStrategy.
 */

export interface ProjectContext {
  /** Available scripts (e.g. from package.json scripts or composer.json) */
  scripts: Record<string, string>;
  /** Whether this is a monorepo (workspaces) */
  isMonorepo: boolean;
  /** Workspace globs (e.g. ["packages/*"]) */
  workspaceGlobs: string[];
  /** Package manager id for Node only: 'yarn' | 'pnpm' | 'npm' */
  pm?: string;
}

export interface BuildStrategy {
  readonly name: string;
  /** Return true if this strategy applies to the given workspace */
  detect(workspacePath: string): Promise<boolean>;
  /** Load project context (scripts, monorepo, etc.) after detect. */
  getContext(workspacePath: string): Promise<ProjectContext>;
  /** Install dependencies. No-op if not applicable. */
  install(workspacePath: string): Promise<void>;
  /** Build command string, or null if no build step. */
  buildCommand(context: ProjectContext): string | null;
  /** Test command string, or null if no test step. */
  testCommand(context: ProjectContext): string | null;
  /** Lint command string, or null if no lint step. */
  lintCommand(context: ProjectContext): string | null;
  /** Human-readable label for prompts (e.g. "pnpm (Node.js)", "Composer (PHP 8.x)"). Context optional for pm-specific label. */
  promptLabel(context?: ProjectContext): string;
  /** Docker image for sandboxed execution, or null to run on host. */
  dockerImage?(context?: ProjectContext): string | null;
}

/** Result of detecting project type in a workspace. */
export interface DetectedProject {
  strategy: BuildStrategy;
  context: ProjectContext;
}
