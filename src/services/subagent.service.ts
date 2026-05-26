/**
 * Subagent Service
 * Manages subagent configurations and execution
 */

import { Task } from '../database/repositories/task.repository.js';
import { cursurService } from './cursur.service.js';

export interface SubagentConfig {
  name: string;
  specialization: string;
  prompt: string;
  tools?: string[];
  model?: string;
}

export interface SubagentResult {
  subagentName: string;
  output: string;
  success: boolean;
  error?: string;
}

export interface SubagentExecutionResult {
  mainAgentOutput: string;
  subagentResults: SubagentResult[];
  mergedOutput: string;
}

export class SubagentService {
  /**
   * Determine if task should use subagents based on complexity
   */
  shouldUseSubagents(task: Task, complexityThreshold: number = 5): boolean {
    let complexityScore = 0;

    // Count files to modify/read
    complexityScore += (task.filesToModify?.length || 0) * 2;
    complexityScore += (task.filesToRead?.length || 0);

    // Check for dependencies
    if (task.dependencies && task.dependencies.length > 0) {
      complexityScore += task.dependencies.length * 2;
    }

    // Check description length (longer = more complex)
    if (task.description) {
      const descLength = task.description.length;
      if (descLength > 1000) complexityScore += 3;
      else if (descLength > 500) complexityScore += 2;
      else if (descLength > 200) complexityScore += 1;
    }

    // Check for multiple specializations needed
    const keywords = [
      'api', 'database', 'frontend', 'backend', 'test', 'deploy',
      'refactor', 'migrate', 'integrate', 'implement', 'design'
    ];
    const descLower = (task.description || '').toLowerCase();
    const matchedKeywords = keywords.filter(kw => descLower.includes(kw));
    complexityScore += matchedKeywords.length;

    return complexityScore >= complexityThreshold;
  }

  /**
   * Create subagent configurations from task analysis
   */
  createSubagentConfigs(task: Task): SubagentConfig[] {
    const configs: SubagentConfig[] = [];
    const descLower = (task.description || '').toLowerCase();

    // Research subagent - for tasks requiring investigation
    if (descLower.includes('research') || 
        descLower.includes('investigate') || 
        descLower.includes('analyze') ||
        task.filesToRead && task.filesToRead.length > 3) {
      configs.push({
        name: 'research',
        specialization: 'code-research',
        prompt: `Research and analyze the codebase to understand: ${task.title}\n\nFocus on:\n- Understanding existing patterns\n- Identifying dependencies\n- Finding relevant code sections\n- Documenting findings`,
        tools: ['codebase_search', 'read_file', 'grep'],
      });
    }

    // Terminal subagent - for tasks requiring command execution
    if (descLower.includes('install') || 
        descLower.includes('build') || 
        descLower.includes('test') ||
        descLower.includes('deploy') ||
        descLower.includes('migrate')) {
      configs.push({
        name: 'terminal',
        specialization: 'command-execution',
        prompt: `Execute terminal commands for: ${task.title}\n\nFocus on:\n- Running build commands\n- Executing tests\n- Installing dependencies\n- Running migrations`,
        tools: ['run_terminal_cmd'],
      });
    }

    // Parallel subagent - for independent work that can be done in parallel
    if (task.filesToModify && task.filesToModify.length > 2) {
      // Check if files are independent (different directories)
      const dirs = new Set(task.filesToModify.map(f => f.split('/').slice(0, -1).join('/')));
      if (dirs.size > 1) {
        configs.push({
          name: 'parallel',
          specialization: 'parallel-implementation',
          prompt: `Work on independent parts of: ${task.title}\n\nFocus on:\n- Implementing changes in isolated modules\n- Ensuring no cross-dependencies\n- Completing work in parallel`,
          tools: ['read_file', 'write', 'search_replace'],
        });
      }
    }

    // Default subagents if none match
    if (configs.length === 0) {
      // Add research subagent for complex tasks
      if (this.shouldUseSubagents(task, 3)) {
        configs.push({
          name: 'research',
          specialization: 'code-research',
          prompt: `Research and understand the context for: ${task.title}\n\n${task.description || ''}`,
          tools: ['codebase_search', 'read_file'],
        });
      }
    }

    return configs;
  }

  /**
   * Load file-based subagent configs from .cursur/agents/*.md.
   * Returns SubagentConfig[] with name, specialization (from description or name), and prompt (body).
   */
  async loadFileBasedSubagentConfigs(workspacePath: string): Promise<SubagentConfig[]> {
    const contents = await cursurService.getSubagentContents(workspacePath);
    return contents.map((c) => ({
      name: c.name,
      specialization: c.description || c.name,
      prompt: c.body || '',
      tools: undefined,
      model: undefined,
    }));
  }

  /**
   * Merge task-derived configs with file-based configs.
   * By name, file-based overrides task-derived; then file-based configs not in task list are appended.
   */
  mergeSubagentConfigs(
    taskConfigs: SubagentConfig[],
    fileConfigs: SubagentConfig[]
  ): SubagentConfig[] {
    const byName = new Map<string, SubagentConfig>();
    for (const c of taskConfigs) {
      byName.set(c.name, c);
    }
    for (const c of fileConfigs) {
      byName.set(c.name, c);
    }
    const taskNames = new Set(taskConfigs.map((c) => c.name));
    const merged = [...taskConfigs];
    for (const c of fileConfigs) {
      if (!taskNames.has(c.name)) {
        merged.push(c);
      } else {
        const idx = merged.findIndex((m) => m.name === c.name);
        if (idx >= 0) merged[idx] = c;
      }
    }
    return merged;
  }

  /**
   * Parse subagent execution results from Cursor CLI output
   */
  parseSubagentResults(output: string): SubagentResult[] {
    const results: SubagentResult[] = [];
    
    // Look for subagent markers in output
    // Format: [SUBAGENT:name] ... output ... [/SUBAGENT:name]
    const subagentRegex = /\[SUBAGENT:(\w+)\]([\s\S]*?)\[\/SUBAGENT:\1\]/g;
    let match;
    
    while ((match = subagentRegex.exec(output)) !== null) {
      const [, name, content] = match;
      results.push({
        subagentName: name,
        output: content.trim(),
        success: !content.includes('ERROR') && !content.includes('FAILED'),
      });
    }

    // Also check for JSON format: {"subagents": [{"name": "...", "output": "..."}]}
    try {
      const jsonMatch = output.match(/\{"subagents":\s*\[[\s\S]*?\]\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (Array.isArray(parsed.subagents)) {
          for (const subagent of parsed.subagents) {
            results.push({
              subagentName: subagent.name || 'unknown',
              output: subagent.output || '',
              success: subagent.success !== false,
              error: subagent.error,
            });
          }
        }
      }
    } catch (e) {
      // Ignore JSON parse errors
    }

    return results;
  }

  /**
   * Merge subagent results into main output
   */
  mergeSubagentResults(
    mainOutput: string,
    subagentResults: SubagentResult[]
  ): string {
    if (subagentResults.length === 0) {
      return mainOutput;
    }

    const sections: string[] = [mainOutput];
    
    sections.push('\n\n## Subagent Results\n');
    
    for (const result of subagentResults) {
      const status = result.success ? '✅' : '❌';
      sections.push(`### ${status} ${result.subagentName}`);
      sections.push(result.output);
      if (result.error) {
        sections.push(`\n**Error:** ${result.error}`);
      }
      sections.push('');
    }

    return sections.join('\n');
  }

  /**
   * Build prompt with subagent instructions
   */
  buildPromptWithSubagents(
    basePrompt: string,
    subagentConfigs: SubagentConfig[],
    workspacePath?: string
  ): string {
    if (subagentConfigs.length === 0) {
      return basePrompt;
    }

    const subagentInstructions = [
      '\n\n## Subagent Coordination',
      'You have access to the following subagents that can help with this task:',
      '',
    ];

    // Add workspace path information if provided
    if (workspacePath) {
      subagentInstructions.push(
        `**Workspace Path:** \`${workspacePath}\``,
        `All file operations and terminal commands should be executed in this directory.`,
        `The current working directory is already set to: \`${workspacePath}\``,
        ''
      );
    }

    for (const config of subagentConfigs) {
      subagentInstructions.push(`### ${config.name} (${config.specialization})`);
      
      // Enhance terminal subagent prompt with workspace path
      let enhancedPrompt = config.prompt;
      if (config.name === 'terminal' && workspacePath) {
        enhancedPrompt = `${config.prompt}\n\n**Important:** All terminal commands will run in workspace directory: \`${workspacePath}\`. You don't need to \`cd\` to this path - commands execute in this directory by default.`;
      }
      
      subagentInstructions.push(enhancedPrompt);
      if (config.tools && config.tools.length > 0) {
        subagentInstructions.push(`\nAvailable tools: ${config.tools.join(', ')}`);
      }
      subagentInstructions.push('');
    }

    subagentInstructions.push(
      'You can delegate work to these subagents or use them in parallel.',
      'When subagents complete their work, integrate their results into your solution.'
    );

    return basePrompt + '\n' + subagentInstructions.join('\n');
  }
}

export const subagentService = new SubagentService();
