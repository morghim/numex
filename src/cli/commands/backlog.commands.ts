/**
 * Backlog CLI Commands
 * Commands for managing GitHub Project backlog
 */

import { Command } from 'commander';
import inquirer from 'inquirer';
import { githubProjectBacklogService } from '../../services/github-project-backlog.service.js';
import { projectService } from '../../services/project.service.js';
import { container } from '../../container.js';
import { cursorAgentService } from '../../services/cursor-agent.service.js';
import { analyzeCodebase } from '../../services/codebase-analysis.service.js';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';
import { config } from '../../config/index.js';
import {
  type IssueType,
  DEFAULT_ISSUE_TYPE,
  parseTypeFromResponse,
  ensureValidType,
  buildIssueBody,
  parseSectionsFromResponse,
  mergeLabels as mergeTypeAndLabels,
} from '../../services/backlog-issue-templates.js';
import { runDiscussionForIssue } from '../../services/discussion-runner.service.js';

export function registerBacklogCommands(program: Command) {
  const backlogCmd = program
    .command('backlog')
    .description('Manage GitHub Project backlog')
    .alias('bl');

  // Add task to backlog
  backlogCmd
    .command('add')
    .description('Add task to GitHub Project backlog')
    .option('--workspace <path>', 'Project workspace path')
    .option('--repo <repo>', 'GitHub repository (owner/repo)')
    .option('--project-id <id>', 'GitHub Project ID')
    .option('--issue <number>', 'Issue number (if adding existing issue)')
    .option('--title <title>', 'Task title (if creating new issue)')
    .option('--body <body>', 'Task description')
    .option('--labels <labels>', 'Comma-separated labels')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        // Get project
        const project = await projectService.getProjectByWorkspace(workspacePath);
        if (!project) {
          formatError('Project not found');
          process.exit(1);
        }

        const repo = options.repo || project.project.githubRepo;
        if (!repo) {
          formatError('GitHub repository not specified');
          process.exit(1);
        }

        const projectNumber = project.project.githubProjectNumber;
        const projectOwner = project.project.githubProjectOwner || repo.split('/')[0];
        
        if (!projectNumber) {
          formatError('GitHub Project Number not configured. Please run: npm run init');
          process.exit(1);
        }

        formatSection('Adding Task to Backlog');

        let result;
        if (options.issue) {
          // Add existing issue
          formatInfo(`Adding existing issue #${options.issue} to backlog...`);
          result = await githubProjectBacklogService.addExistingIssueToBacklog(
            projectNumber,
            projectOwner,
            repo,
            parseInt(options.issue, 10)
          );
        } else if (options.title) {
          // Create new issue and add to backlog
          formatInfo(`Creating new issue and adding to backlog...`);
          result = await githubProjectBacklogService.createIssueAndAddToBacklog({
            projectNumber,
            projectOwner,
            repo,
            issueNumber: 0, // Auto-assigned
            title: options.title,
            body: options.body,
            labels: options.labels ? options.labels.split(',') : undefined,
          });
        } else {
          formatError('Either --issue or --title must be provided');
          process.exit(1);
        }

        if (result.success) {
          formatSuccess(`✅ Task added to backlog!`);
          console.log(`   Issue: #${result.issueNumber}`);
          if (result.projectItemId) {
            console.log(`   Project Item ID: ${result.projectItemId}`);
          }
        } else {
          formatError(`Failed to add task: ${result.error}`);
          process.exit(1);
        }
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });

  // Start epic: create issue, add to backlog, post discussion opener (Issue #90); optional agent-led discussion
  backlogCmd
    .command('epic')
    .description('Start an epic: create a new issue, add it to the backlog, and post a comment to open discussion. Use when ready, run workflow discovery for this issue to generate the plan.')
    .option('--workspace <path>', 'Project workspace path')
    .option('--repo <repo>', 'GitHub repository (owner/repo)')
    .option('--title <title>', 'Epic title (e.g. "Epic: Add SSO")')
    .option('--body <body>', 'Epic description')
    .option('--no-comment', 'Do not post the discussion opener comment on the issue')
    .option('--start-discuss', 'After creating the epic, run agent-led discussion and post the result (optional --multi-agent, --post-final)')
    .option('--multi-agent', 'With --start-discuss: use multiple role-based agents for discussion')
    .option('--post-final', 'With --start-discuss: post only the final summary (default). Use --no-post-final to post each agent turn')
    .option('--no-post-final', 'With --start-discuss and --multi-agent: post each agent turn as a separate comment')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected. Use --workspace <path> or run from a project directory.');
          process.exit(1);
        }

        const project = await projectService.getProjectByWorkspace(workspacePath);
        if (!project) {
          formatError('Project not found');
          process.exit(1);
        }

        const repo = options.repo || project.project.githubRepo;
        if (!repo) {
          formatError('GitHub repository not specified. Set repo in project or use --repo.');
          process.exit(1);
        }

        const title = options.title?.trim();
        if (!title) {
          formatError('Epic title is required. Use --title "Epic: ..."');
          process.exit(1);
        }

        const projectNumber = project.project.githubProjectNumber;
        const projectOwner = project.project.githubProjectOwner || repo.split('/')[0];
        if (!projectNumber) {
          formatError('GitHub Project not configured. Run project sync or init first.');
          process.exit(1);
        }

        formatSection('Start epic (add to backlog + open discussion)');
        formatInfo(`Creating issue and adding to backlog: ${title}`);

        const result = await githubProjectBacklogService.createIssueAndAddToBacklog({
          projectNumber,
          projectOwner,
          repo,
          issueNumber: 0,
          title,
          body: options.body || '',
        });

        if (!result.success || result.issueNumber == null) {
          formatError(result.error ?? 'Failed to create epic or add to backlog');
          process.exit(1);
        }

        formatSuccess(`✅ Epic added to backlog`);
        console.log(`   Issue: #${result.issueNumber}`);
        if (result.projectItemId) {
          console.log(`   Project Item ID: ${result.projectItemId}`);
        }

        const postComment = options.comment !== false;
        if (postComment) {
          const discussionComment =
            '**Epic opened for discussion.**\n\nComment here to discuss scope and requirements. When ready, mention the bot with `/proceed-to-plan` to generate the plan and create sub-issues.';
          try {
            await container.github.postComment(repo, result.issueNumber, discussionComment);
            formatInfo('   Discussion opener comment posted on the issue.');
          } catch (err) {
            formatInfo('   (Could not post discussion comment; you can comment on the issue manually.)');
          }
        }

        const startDiscuss = options.startDiscuss === true;
        const multiAgent = options.multiAgent === true;
        const postOnlyFinal = options.postFinal !== false;

        if (startDiscuss) {
          formatSection('Agent-led discussion');
          formatInfo(`Running discussion for new epic issue #${result.issueNumber}...`);
          const discussResult = await runDiscussionForIssue({
            repo,
            issueNumber: result.issueNumber,
            workspacePath,
            multiAgent,
            postOnlyFinal,
          });
          if (discussResult.success && discussResult.discussionMarkdown) {
            const markdown = discussResult.discussionMarkdown;
            console.log('\n--- Discussion result ---\n');
            console.log(markdown);
            console.log('\n--- End ---\n');
            if (postOnlyFinal || !discussResult.agentTurns?.length) {
              const comment = `**Agent-led discussion** (from \`backlog epic --start-discuss\`)${multiAgent ? ' — final summary' : ''}\n\n${markdown}`;
              try {
                await container.github.postComment(repo, result.issueNumber, comment);
                formatSuccess('Discussion result posted to issue.');
              } catch (err) {
                formatInfo('Could not post discussion to issue (non-fatal).');
              }
            } else if (discussResult.agentTurns?.length) {
              for (let i = 0; i < discussResult.agentTurns.length; i++) {
                await container.github.postComment(repo, result.issueNumber, `**Discussion turn ${i + 1}**\n\n${discussResult.agentTurns[i]}`);
              }
              formatSuccess(`Posted ${discussResult.agentTurns.length} discussion turn(s) to issue.`);
            }
          } else {
            formatError(discussResult.error ?? 'Discussion failed (non-fatal).');
          }
        }

        console.log('');
        formatInfo('Next steps:');
        console.log(`   • Open the issue on GitHub to discuss.`);
        console.log(`   • When ready to plan: npx tsx src/cli/index.ts workflow discovery --repo ${repo} --issue ${result.issueNumber} --workspace ${workspacePath}`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });

  // Smart add task to backlog with AI verification
  backlogCmd
    .command('smart-add')
    .description('Smart AI agent to verify idea and add task to GitHub Project backlog')
    .alias('sa')
    .option('--workspace <path>', 'Project workspace path')
    .option('--idea <idea>', 'Initial idea/task description (optional, will prompt if not provided)')
    .action(async (options) => {
      try {
        formatSection('🤖 Smart AI Backlog Agent');
        
        // Step 1: Get workspace and project
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const project = await projectService.getProjectByWorkspace(workspacePath);
        if (!project) {
          formatError('Project not found');
          process.exit(1);
        }

        const repo = project.project.githubRepo;
        if (!repo) {
          formatError('GitHub repository not specified');
          process.exit(1);
        }

        const projectNumber = project.project.githubProjectNumber;
        const projectOwner = project.project.githubProjectOwner || repo.split('/')[0];
        
        if (!projectNumber) {
          formatError('GitHub Project Number not configured. Please run: npm run init');
          process.exit(1);
        }

        formatInfo(`📁 Project: ${project.project.name}`);
        formatInfo(`📂 Workspace: ${workspacePath}`);
        formatInfo(`🔗 Repository: ${repo}`);

        // Step 2: Analyze codebase to understand project structure
        formatInfo('\n🔍 Analyzing codebase structure...');
        let codebaseContext = '';
        try {
          const codebaseAnalysis = await analyzeCodebase(workspacePath);
          
          // Build codebase context for AI
          const contextParts: string[] = [];
          
          if (codebaseAnalysis.framework) {
            contextParts.push(`- Framework: ${codebaseAnalysis.framework}`);
          }
          if (codebaseAnalysis.primaryLanguage !== 'unknown') {
            contextParts.push(`- Primary Language: ${codebaseAnalysis.primaryLanguage}`);
          }
          if (codebaseAnalysis.packageManager !== 'unknown') {
            contextParts.push(`- Package Manager: ${codebaseAnalysis.packageManager}`);
          }
          
          // Key dependencies (limit to 15 most relevant)
          const keyDeps = codebaseAnalysis.dependencies.backend
            .filter(dep => 
              !dep.startsWith('@types/') && 
              !dep.includes('test') &&
              dep.length < 30
            )
            .slice(0, 15);
          
          if (keyDeps.length > 0) {
            contextParts.push(`- Key Dependencies: ${keyDeps.join(', ')}`);
          }
          
          // Project structure
          if (codebaseAnalysis.structure.length > 0) {
            contextParts.push(`- Project Structure: ${codebaseAnalysis.structure.slice(0, 10).join(', ')}`);
          }
          
          // File patterns
          if (codebaseAnalysis.filePatterns.backend.length > 0) {
            contextParts.push(`- Backend Files: ${codebaseAnalysis.filePatterns.backend.length} files detected`);
            const sampleBackend = codebaseAnalysis.filePatterns.backend.slice(0, 5);
            if (sampleBackend.length > 0) {
              contextParts.push(`  Sample: ${sampleBackend.join(', ')}`);
            }
          }
          
          if (codebaseAnalysis.filePatterns.frontend.length > 0) {
            contextParts.push(`- Frontend Files: ${codebaseAnalysis.filePatterns.frontend.length} files detected`);
            const sampleFrontend = codebaseAnalysis.filePatterns.frontend.slice(0, 5);
            if (sampleFrontend.length > 0) {
              contextParts.push(`  Sample: ${sampleFrontend.join(', ')}`);
            }
          }
          
          codebaseContext = contextParts.join('\n');
          
          formatInfo('✅ Codebase analysis complete');
          formatInfo(`   Framework: ${codebaseAnalysis.framework || 'Unknown'}`);
          formatInfo(`   Language: ${codebaseAnalysis.primaryLanguage}`);
          formatInfo(`   Total Files: ${codebaseAnalysis.totalFiles}`);
        } catch {
          formatInfo('⚠️  Could not analyze codebase, continuing without context');
          codebaseContext = 'Codebase analysis unavailable';
        }

        // Step 3: Get user's initial idea
        let userIdea = options.idea;
        if (!userIdea) {
          const { idea } = await inquirer.prompt([
            {
              type: 'input',
              name: 'idea',
              message: '💡 What task or feature would you like to add to the backlog?',
              validate: (input: string) => input.trim().length > 0 || 'Please provide a task description',
            },
          ]);
          userIdea = idea;
        }

        formatInfo(`\n📝 Your idea: ${userIdea}`);

        // Initialize task variables
        let taskTitle = userIdea;
        let taskDescription = userIdea;
        let taskLabels: string[] | undefined = undefined;
        let taskNotes = '';
        let suggestedFiles = '';
        let issueType: IssueType = DEFAULT_ISSUE_TYPE;
        let finalSummaryBlockStored = '';

        // Step 4: Use AI to verify and refine the idea with codebase context (interactive if needed)
        formatInfo('\n🤖 AI Agent is analyzing your idea with codebase knowledge...\n');
        
        let currentIdea = userIdea;
        let clarificationNeeded = true;
        let conversationHistory = '';
        const maxClarificationRounds = 3;
        let clarificationRound = 0;
        let resumeSessionId: string | undefined;

        // Loop to get clarification if needed
        while (clarificationNeeded && clarificationRound < maxClarificationRounds) {
          const verificationPrompt = `You are a helpful AI assistant helping to verify and refine a task idea for a GitHub project backlog.

**PROJECT CONTEXT:**
${codebaseContext}

**USER'S IDEA:**
"${currentIdea}"

${conversationHistory ? `**CONVERSATION HISTORY:**
${conversationHistory}` : ''}

**YOUR TASK:**
1. Analyze if the user's idea is CLEAR and ACTIONABLE based on the codebase context.
2. If the idea is UNCLEAR or MISSING CRITICAL DETAILS, ask SPECIFIC clarifying questions (1-2 questions max).
3. If the idea is CLEAR, provide a final summary with Type, Title, template sections, Suggested Files/Locations, Labels, and Notes.

**DECISION RULES:**
- If idea is vague (e.g., "add feature", "fix bug", "improve something") → ASK for clarification
- If idea lacks technical details (e.g., no mention of where/how to implement) → ASK for clarification
- If idea is clear and specific → Provide FINAL_SUMMARY

**OUTPUT FORMAT:**

If clarification is needed, respond with:
NEED_CLARIFICATION:
Question: [your specific clarifying question based on codebase context]

If idea is clear, respond with FINAL_SUMMARY. Include Type (bug | feature | task | docs; default feature). Then include sections by type:

For Type bug:
  Type: bug
  Title: [task title, max 80 chars]
  Description: [what’s wrong and impact]
  Steps to Reproduce: [numbered steps]
  Expected behavior: [what should happen]
  Actual behavior: [what actually happens]
  Environment: [OS, browser/version, or N/A]
  Suggested Files/Locations: [file paths or directories]
  Labels: [comma-separated or "none"]
  Notes: [dependencies, considerations]

For Type feature (or task/docs):
  Type: feature
  Title: [task title, max 80 chars]
  Description: [overview of the feature]
  Summary: [brief summary]
  Acceptance criteria: [bullet list]
  Suggested implementation: [high-level approach or file areas]
  Suggested Files/Locations: [file paths or directories]
  Labels: [comma-separated or "none"]
  Notes: [dependencies, considerations]

Analyze the idea and respond accordingly.`;

          const aiResponse = await cursorAgentService.spawnAgentAndCollectResponse(
            verificationPrompt,
            workspacePath,
            {
              mode: 'ask', // Use 'ask' mode for interactive clarification
              timeout: 300000, // 5 minutes
              model: config.model, // Use MODEL from environment variable
              resumeSessionId,
            }
          );

          if (typeof aiResponse === 'object' && aiResponse !== null && 'sessionId' in aiResponse && aiResponse.sessionId) {
            resumeSessionId = aiResponse.sessionId;
          }
          const responseText = typeof aiResponse === 'string' ? aiResponse : aiResponse.text;
          console.log('\n🤖 AI Agent Response:');
          console.log(responseText);

          // Check if clarification is needed - more flexible matching
          // Look for NEED_CLARIFICATION in various formats
          const hasClarification = /NEED_CLARIFICATION/i.test(responseText) || 
                                   /clarifying questions?/i.test(responseText) ||
                                   /too vague/i.test(responseText) ||
                                   /please clarify/i.test(responseText) ||
                                   /Question\s*\d*:/i.test(responseText);
          
          // Extract question(s) - look for various formats with better matching
          // Try multiple patterns to catch different response formats
          let questionMatch = responseText.match(/NEED_CLARIFICATION:\s*\nQuestion:?\s*(.+?)(?:\n\n|\n\*\*Question|$)/is);
          if (!questionMatch) {
            // Try to match "**Question 1:**" format with markdown
            questionMatch = responseText.match(/\*\*Question\s*1:?\*\*\s*(.+?)(?:\n\n|\n\*\*Question\s*2|$)/is);
          }
          if (!questionMatch) {
            // Try without markdown but with "Question 1:"
            questionMatch = responseText.match(/Question\s*1:?\s*(.+?)(?:\n\n|\n\*\*Question\s*2|$)/is);
          }
          if (!questionMatch) {
            // Try even simpler - just "Question:"
            questionMatch = responseText.match(/Question:?\s*(.+?)(?:\n\n|\n\*\*|$)/is);
          }
          
          // Extract second question if exists
          let questionMatch2 = responseText.match(/\*\*Question\s*2:?\*\*\s*(.+?)(?:\n\n|\n\*\*|$)/is);
          if (!questionMatch2) {
            questionMatch2 = responseText.match(/Question\s*2:?\s*(.+?)(?:\n\n|\n\*\*|$)/is);
          }

          // Extract Type and FINAL_SUMMARY block for template parsing (full block for section extraction)
          const parsedType = parseTypeFromResponse(responseText);
          const finalSummaryBlockMatch = responseText.match(/FINAL_SUMMARY:\s*([\s\S]*)/);
          const finalSummaryBlock = finalSummaryBlockMatch ? finalSummaryBlockMatch[1].trim() : '';
          const finalSummaryMatch = responseText.match(/FINAL_SUMMARY:\s*\nTitle:\s*(.+?)\nDescription:\s*(.+?)\n(?:Suggested Files\/Locations:\s*(.+?)\n)?Labels:\s*(.+?)\nNotes:\s*(.+?)(?:\n|$)/s);

          if (hasClarification && questionMatch) {
            // Need clarification - ask user
            clarificationRound++;
            let question = questionMatch[1].trim();
            
            // Clean up question text
            question = question.replace(/^\*\*/, '').replace(/\*\*$/, '').trim();
            
            // If there's a second question, combine them
            if (questionMatch2) {
              const question2 = questionMatch2[1].trim().replace(/^\*\*/, '').replace(/\*\*$/, '').trim();
              question = `${question}\n\n${question2}`;
            }
            
            formatInfo(`\n❓ Clarification needed (round ${clarificationRound}/${maxClarificationRounds}):`);
            console.log(`\n${question}\n`);

            const { answer } = await inquirer.prompt([
              {
                type: 'input',
                name: 'answer',
                message: 'Your answer:',
                validate: (input: string) => input.trim().length > 0 || 'Please provide an answer',
              },
            ]);

            // Update conversation history and current idea
            conversationHistory += `\nAI Question: ${question}\nUser Answer: ${answer}\n`;
            currentIdea = `${currentIdea}\n\nAdditional context: ${answer}`;
            
            formatInfo('🔄 Continuing analysis with additional information...\n');
          } else if (finalSummaryMatch) {
            clarificationNeeded = false;
            issueType = ensureValidType(parsedType);
            finalSummaryBlockStored = finalSummaryBlock;
            taskTitle = finalSummaryMatch[1].trim();
            taskDescription = finalSummaryMatch[2].trim();
            suggestedFiles = finalSummaryMatch[3]?.trim() || '';
            const labelsStr = finalSummaryMatch[4].trim();
            const suggestedLabels = labelsStr && labelsStr.toLowerCase() !== 'none'
              ? labelsStr.split(',').map(l => l.trim()).filter(Boolean)
              : undefined;
            taskLabels = mergeTypeAndLabels(issueType, suggestedLabels);
            taskNotes = finalSummaryMatch[5].trim();
          } else {
            formatInfo('⚠️  Could not parse AI response clearly. Proceeding with extracted information...');
            clarificationNeeded = false;
            issueType = parseTypeFromResponse(responseText);
            issueType = ensureValidType(issueType);
            taskLabels = mergeTypeAndLabels(issueType, undefined);
            const lines = responseText.split('\n').filter(l => l.trim());
            taskTitle = lines.find(l => l.toLowerCase().includes('title:'))?.replace(/title:/i, '').trim() || 
                       lines[0].substring(0, 80) || userIdea;
            taskDescription = responseText.substring(0, 2000) || userIdea;
          }
        }

        if (clarificationNeeded) {
          formatInfo(`\n⚠️  Reached maximum clarification rounds (${maxClarificationRounds}). Using available information...`);
          issueType = DEFAULT_ISSUE_TYPE;
          taskLabels = mergeTypeAndLabels(issueType, undefined);
          taskTitle = currentIdea.substring(0, 80) || userIdea;
          taskDescription = currentIdea;
        }

        // Build body from template when we have parsed FINAL_SUMMARY; otherwise use description as fallback.
        // Fallback when section extraction fails or throws: use raw FINAL_SUMMARY block or taskDescription as body.
        let issueBody: string;
        if (finalSummaryBlockStored) {
          const fallbackDescription = finalSummaryBlockStored.substring(0, 2000) || taskDescription;
          try {
            const sections = parseSectionsFromResponse(finalSummaryBlockStored, issueType);
            const hasTemplateSections = Object.keys(sections).length > 0;
            const bodyFallback = hasTemplateSections ? taskDescription : fallbackDescription;
            issueBody = buildIssueBody(issueType, sections, bodyFallback);
            if (!hasTemplateSections) {
              formatInfo('⚠️  Template sections could not be extracted; using full summary as issue body.\n');
            }
          } catch {
            issueBody = fallbackDescription;
            formatInfo('⚠️  Template section extraction failed; using full summary as issue body.\n');
          }
        } else {
          issueBody = taskDescription;
        }

        // Enhance body with codebase context if available
        if (codebaseContext && codebaseContext !== 'Codebase analysis unavailable') {
          const codebaseInfo = `\n\n## Codebase Context\n\n${codebaseContext}`;
          issueBody += codebaseInfo;
        }

        // Add suggested files if available
        if (suggestedFiles) {
          issueBody += `\n\n## Suggested Implementation Locations\n\n${suggestedFiles}`;
        }

        // Step 6: Display task summary and ask user to confirm
        formatSection('📋 Task Summary');
        console.log(`Title: ${taskTitle}`);
        console.log(`Description: ${issueBody.substring(0, 300)}${issueBody.length > 300 ? '...' : ''}`);
        if (suggestedFiles) {
          console.log(`\nSuggested Files/Locations: ${suggestedFiles.substring(0, 150)}${suggestedFiles.length > 150 ? '...' : ''}`);
        }
        if (taskLabels && taskLabels.length > 0) {
          console.log(`Labels: ${taskLabels.join(', ')}`);
        }
        if (taskNotes) {
          console.log(`Notes: ${taskNotes.substring(0, 200)}${taskNotes.length > 200 ? '...' : ''}`);
        }

        // Ask user to confirm before submitting
        const { confirm } = await inquirer.prompt([
          {
            type: 'confirm',
            name: 'confirm',
            message: '\n✅ Submit this task to the GitHub backlog?',
            default: true,
          },
        ]);

        if (!confirm) {
          formatInfo('Task submission cancelled');
          return;
        }

        // Step 7: Add to backlog
        formatSection('Adding Task to Backlog');
        formatInfo('Creating GitHub issue and adding to backlog...');

        const result = await githubProjectBacklogService.createIssueAndAddToBacklog({
          projectNumber,
          projectOwner,
          repo,
          issueNumber: 0,
          title: taskTitle,
          body: issueBody + (taskNotes ? `\n\n**Notes:**\n${taskNotes}` : ''),
          labels: taskLabels,
        });

        if (result.success) {
          formatSuccess(`\n✅ Task successfully added to backlog!`);
          console.log(`   Issue: #${result.issueNumber}`);
          console.log(`   Repository: ${repo}`);
          if (result.projectItemId) {
            console.log(`   Project Item ID: ${result.projectItemId}`);
          }
        } else {
          formatError(`Failed to add task: ${result.error}`);
          process.exit(1);
        }
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(`Error: ${errorMessage}`);
        process.exit(1);
      }
    });

  // List backlog items
  backlogCmd
    .command('list')
    .description('List items in GitHub Project backlog')
    .option('--workspace <path>', 'Project workspace path')
    .option('--project-id <id>', 'GitHub Project ID')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        // Get project
        const project = await projectService.getProjectByWorkspace(workspacePath);
        if (!project) {
          formatError('Project not found');
          process.exit(1);
        }

        const projectNumber = project.project.githubProjectNumber;
        const projectOwner = project.project.githubProjectOwner || project.project.githubRepo.split('/')[0];
        
        if (!projectNumber) {
          formatError('GitHub Project Number not configured. Please run: npm run init');
          process.exit(1);
        }

        formatSection('Backlog Items');

        const items = await githubProjectBacklogService.getBacklogItems(projectNumber, projectOwner);

        if (options.json) {
          console.log(JSON.stringify(items, null, 2));
          return;
        }

        if (items.length === 0) {
          formatInfo('No items in backlog');
          return;
        }

        const tableData = items.map(item => ({
          'Issue #': item.content.number.toString(),
          'Title': item.content.title.substring(0, 50) + (item.content.title.length > 50 ? '...' : ''),
          'URL': item.content.url,
        }));

        formatTable(tableData, ['Issue #', 'Title', 'URL']);
        console.log(`\nTotal: ${items.length} item(s) in backlog`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });

  // Move item to backlog
  backlogCmd
    .command('move')
    .description('Move project item to backlog')
    .option('--workspace <path>', 'Project workspace path')
    .option('--project-id <id>', 'GitHub Project ID')
    .argument('<item-id>', 'Project item ID')
    .action(async (itemId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        // Get project
        const project = await projectService.getProjectByWorkspace(workspacePath);
        if (!project) {
          formatError('Project not found');
          process.exit(1);
        }

        const projectNumber = project.project.githubProjectNumber;
        const projectOwner = project.project.githubProjectOwner || project.project.githubRepo.split('/')[0];
        
        if (!projectNumber) {
          formatError('GitHub Project Number not configured. Please run: npm run init');
          process.exit(1);
        }

        formatSection('Moving Item to Backlog');
        formatInfo(`Moving item ${itemId} to backlog...`);

        await githubProjectBacklogService.moveItemToBacklog(projectNumber, projectOwner, itemId);

        formatSuccess(`✅ Item moved to backlog`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });

  // Add multiple tasks
  backlogCmd
    .command('add-multiple')
    .description('Add multiple tasks to backlog')
    .option('--workspace <path>', 'Project workspace path')
    .option('--repo <repo>', 'GitHub repository (owner/repo)')
    .option('--project-id <id>', 'GitHub Project ID')
    .option('--file <path>', 'JSON file with tasks array')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        // Get project
        const project = await projectService.getProjectByWorkspace(workspacePath);
        if (!project) {
          formatError('Project not found');
          process.exit(1);
        }

        const repo = options.repo || project.project.githubRepo;
        if (!repo) {
          formatError('GitHub repository not specified');
          process.exit(1);
        }

        const projectNumber = project.project.githubProjectNumber;
        const projectOwner = project.project.githubProjectOwner || repo.split('/')[0];
        
        if (!projectNumber) {
          formatError('GitHub Project Number not configured. Please run: npm run init');
          process.exit(1);
        }

        if (!options.file) {
          formatError('--file option is required');
          process.exit(1);
        }

        // Read tasks from file
        const { promises: fs } = await import('fs');
        const fileContent = await fs.readFile(options.file, 'utf-8');
        const tasks = JSON.parse(fileContent);

        if (!Array.isArray(tasks)) {
          formatError('Tasks file must contain an array');
          process.exit(1);
        }

        formatSection('Adding Multiple Tasks to Backlog');
        formatInfo(`Adding ${tasks.length} task(s)...`);

        const results = await githubProjectBacklogService.addMultipleTasksToBacklog(
          projectNumber,
          projectOwner,
          repo,
          tasks
        );

        const successCount = results.filter(r => r.success).length;
        const failCount = results.filter(r => !r.success).length;

        formatSuccess(`✅ Added ${successCount} task(s) to backlog`);
        if (failCount > 0) {
          formatError(`❌ Failed to add ${failCount} task(s)`);
          results.filter(r => !r.success).forEach(r => {
            console.log(`   Issue #${r.issueNumber}: ${r.error}`);
          });
        }
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        formatError(errorMessage);
        process.exit(1);
      }
    });
}
