/**
 * Agent CLI: ask
 */

import type { Command } from 'commander';
import { formatError, formatInfo, formatSection } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';
import { cursorAgentService } from '../../services/cursor-agent.service.js';
import { analyzeCodebase } from '../../services/codebase-analysis.service.js';
import { projectService } from '../../services/project.service.js';
import { buildPromptContext } from '../../utils/prompt-context-builder.js';
import { config } from '../../config/index.js';

export function registerAgentAskCommands(agentCmd: Command): void {
  agentCmd
    .command('ask')
    .description('Ask the agent a question in the current workspace (codebase + optional KB context)')
    .argument('<question>', 'Question to ask the agent')
    .option('--workspace <path>', 'Workspace path')
    .option('--no-kb', 'Do not inject knowledge-base or learned context')
    .action(async (question: string, options: { workspace?: string; kb?: boolean }) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected. Use --workspace <path> or run from a project directory.');
          process.exit(1);
        }

        const q = (question || '').trim();
        if (!q) {
          formatError('Question cannot be empty.');
          process.exit(1);
          return;
        }

        formatSection('Agent Ask');
        formatInfo(`Workspace: ${workspacePath}`);
        formatInfo(`Question: ${q.substring(0, 80)}${q.length > 80 ? '...' : ''}\n`);

        formatInfo('Analyzing codebase...');
        let codebaseContext = '';
        try {
          const codebaseAnalysis = await analyzeCodebase(workspacePath);
          const contextParts: string[] = [];
          if (codebaseAnalysis.framework) contextParts.push(`- Framework: ${codebaseAnalysis.framework}`);
          if (codebaseAnalysis.primaryLanguage !== 'unknown') contextParts.push(`- Primary Language: ${codebaseAnalysis.primaryLanguage}`);
          if (codebaseAnalysis.packageManager !== 'unknown') contextParts.push(`- Package Manager: ${codebaseAnalysis.packageManager}`);
          const keyDeps = codebaseAnalysis.dependencies.backend
            .filter((dep) => !dep.startsWith('@types/') && !dep.includes('test') && dep.length < 30)
            .slice(0, 15);
          if (keyDeps.length > 0) contextParts.push(`- Key Dependencies: ${keyDeps.join(', ')}`);
          if (codebaseAnalysis.structure.length > 0) contextParts.push(`- Project Structure: ${codebaseAnalysis.structure.slice(0, 10).join(', ')}`);
          if (codebaseAnalysis.filePatterns.backend.length > 0) contextParts.push(`- Backend Files: ${codebaseAnalysis.filePatterns.backend.length} files detected`);
          if (codebaseAnalysis.filePatterns.frontend.length > 0) contextParts.push(`- Frontend Files: ${codebaseAnalysis.filePatterns.frontend.length} files detected`);
          codebaseContext = contextParts.join('\n');
          formatInfo('Codebase analysis complete.\n');
        } catch {
          formatInfo('Could not analyze codebase; continuing without codebase context.\n');
          codebaseContext = 'Codebase analysis unavailable.';
        }

        let learnedContextBlock = '';
        const useKb = options.kb !== false;
        if (useKb) {
          try {
            const project = await projectService.getProjectByWorkspace(workspacePath);
            if (project) {
              const { contextBlock } = await buildPromptContext({
                workspacePath,
                projectId: project.project.id,
                taskTitle: q,
                taskDescription: q,
                maxKBEntries: 5,
                maxContextChars: 4000,
              });
              learnedContextBlock = contextBlock;
              if (contextBlock) formatInfo('Injected learned context (rules, skills, KB).\n');
            }
          } catch {
            // Non-fatal
          }
        }

        const prompt = `You are a helpful AI assistant in this workspace. Answer the user's question using the project context below.

${learnedContextBlock ? `${learnedContextBlock}\n` : ''}=== PROJECT CONTEXT ===
${codebaseContext}
=== END PROJECT CONTEXT ===

=== USER QUESTION ===
${q}
=== END QUESTION ===

Answer concisely and accurately.`;

        formatInfo('Asking agent...\n');
        const aiResponse = await cursorAgentService.spawnAgentAndCollectResponse(prompt, workspacePath, {
          mode: 'ask',
          timeout: 300000,
          model: config.model,
        });

        const responseText = typeof aiResponse === 'string' ? aiResponse : aiResponse.text;
        console.log(responseText);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
