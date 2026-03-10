/**
 * Agent CLI: ask
 */

import * as path from 'path';
import type { Command } from 'commander';
import { formatError, formatInfo, formatSection, formatSuccess } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';
import { cursorAgentService } from '../../services/cursor-agent.service.js';
import { analyzeCodebase } from '../../services/codebase-analysis.service.js';
import { projectService } from '../../services/project.service.js';
import { buildPromptContext } from '../../utils/prompt-context-builder.js';
import { config } from '../../config/index.js';
import { showPreviewSummary, confirmApproval } from '../utils/approval.js';
import { cursurService } from '../../services/cursur.service.js';
import { knowledgeBaseService } from '../../services/knowledge-base.service.js';

export function registerAgentAskCommands(agentCmd: Command): void {
  agentCmd
    .command('ask')
    .description('Ask the agent a question in the current workspace (codebase + optional KB context)')
    .argument('<question>', 'Question to ask the agent')
    .option('--workspace <path>', 'Workspace path')
    .option('--no-kb', 'Do not inject knowledge-base or learned context')
    .option('--save-skill <name>', 'Save the answer as a skill in .cursur/skills/<name> (confirm before writing)')
    .option('--save-rule <name>', 'Save the answer as a rule in .cursur/rules/<name>.mdc (confirm before writing)')
    .option('--save-to-kb', 'Save the answer to the knowledge base (confirm before writing)')
    .option('--yes', 'Skip confirmation and add when using --save-skill, --save-rule, or --save-to-kb')
    .option('--dry-run', 'Show preview only; do not write (when using save options)')
    .action(async (
      question: string,
      options: {
        workspace?: string;
        kb?: boolean;
        saveSkill?: string;
        saveRule?: string;
        saveToKb?: boolean;
        yes?: boolean;
        dryRun?: boolean;
      }
    ) => {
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
                maxContextTokens: 1000,
              });
              learnedContextBlock = contextBlock;
              if (contextBlock) formatInfo('Injected learned context (rules, skills, KB).\n');
            }
          } catch {
            // Non-fatal
          }
        }

        const saveSkillName = options.saveSkill?.trim();
        const saveRuleName = options.saveRule?.trim();
        const saveToKb = options.saveToKb === true;
        const saveRequested = Boolean(saveSkillName || saveRuleName || saveToKb);

        let saveInstruction = '';
        if (saveSkillName) {
          saveInstruction = `\nYour answer will be saved as a skill named "${saveSkillName}". Put a one-line description on the first line, then a blank line, then the skill body (markdown).`;
        } else if (saveRuleName) {
          saveInstruction = `\nYour answer will be saved as a rule named "${saveRuleName}". Put a one-line description on the first line, then a blank line, then the rule body (markdown).`;
        } else if (saveToKb) {
          saveInstruction = '\nYour answer may be saved to the knowledge base. Give a concise, self-contained answer.';
        }

        const resolvedWorkspace = path.resolve(workspacePath);
        const prompt = `You are a helpful AI assistant in this workspace. Answer the user's question using the project context below.

${learnedContextBlock ? `${learnedContextBlock}\n` : ''}=== PROJECT CONTEXT ===
${codebaseContext}
=== END PROJECT CONTEXT ===

=== USER QUESTION ===
${q}
=== END QUESTION ===
${saveInstruction}

**Knowledge-base MCP:** For all kb_* tools (kb_list, kb_search, kb_semantic_search, kb_show, kb_delete, kb_update), use \`workspace_path\`: \`${resolvedWorkspace}\`.

Answer concisely and accurately.`;

        formatInfo('Asking agent...\n');
        const aiResponse = await cursorAgentService.spawnAgentAndCollectResponse(prompt, workspacePath, {
          mode: 'ask',
          timeout: 300000,
          model: config.model,
        });

        const responseText = typeof aiResponse === 'string' ? aiResponse : aiResponse.text;
        console.log(responseText);

        if (saveRequested && responseText) {
          const firstLineEnd = responseText.indexOf('\n');
          const description = firstLineEnd > 0 ? responseText.slice(0, firstLineEnd).trim() || 'From agent ask' : responseText.slice(0, 80).trim() || 'From agent ask';
          const body = firstLineEnd > 0 ? responseText.slice(firstLineEnd + 1).trim() : responseText;

          const previewLines: string[] = [];
          if (saveSkillName) previewLines.push(`Skill: ${saveSkillName}`);
          if (saveRuleName) previewLines.push(`Rule: ${saveRuleName}`);
          if (saveToKb) previewLines.push('Knowledge base entry');
          previewLines.push(`Description: ${description.slice(0, 120)}${description.length > 120 ? '...' : ''}`);
          previewLines.push(`Body preview: ${body.slice(0, 200)}${body.length > 200 ? '...' : ''}`);
          showPreviewSummary(previewLines.join('\n'), 'Save to workspace?');

          const message =
            saveSkillName ? 'Add this as a skill?' : saveRuleName ? 'Add this as a rule?' : 'Add this to the knowledge base?';
          const approved = await confirmApproval({
            yes: options.yes,
            dryRun: options.dryRun,
            message,
          });

          if (approved && !options.dryRun) {
            try {
              if (saveSkillName) {
                const created = await cursurService.createSkill(workspacePath, saveSkillName, { description, body });
                formatSuccess(`Created skill: ${created}`);
              } else if (saveRuleName) {
                const created = await cursurService.createRule(workspacePath, saveRuleName, { description, body });
                formatSuccess(`Created rule: ${created}`);
              } else if (saveToKb) {
                const project = await projectService.getProjectByWorkspace(workspacePath);
                if (!project) {
                  formatError('Project not found. Register the workspace first.');
                } else {
                  await knowledgeBaseService.addEntry(workspacePath, {
                    projectId: project.project.id,
                    agentId: 'cli',
                    contentType: 'documentation',
                    content: { title: q.slice(0, 200), summary: q, text: responseText },
                  });
                  formatSuccess('Added entry to knowledge base.');
                }
              }
            } catch (writeErr: unknown) {
              formatError(writeErr instanceof Error ? writeErr.message : String(writeErr));
              process.exit(1);
            }
          } else if (options.dryRun) {
            formatInfo('Dry run: no files written.');
          } else {
            formatInfo('Skipped.');
          }
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
