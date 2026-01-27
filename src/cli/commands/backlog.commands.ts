/**
 * Backlog CLI Commands
 * Commands for managing GitHub Project backlog
 */

import { Command } from 'commander';
import inquirer from 'inquirer';
import { githubProjectBacklogService } from '../../services/github-project-backlog.service.js';
import { githubCLI } from '../../services/github-cli.service.js';
import { projectService } from '../../services/project.service.js';
import { cursorAgentService } from '../../services/cursor-agent.service.js';
import { analyzeCodebase } from '../../services/codebase-analysis.service.js';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection } from '../utils/output.js';
import { selectProject } from '../utils/prompts.js';
import { config } from '../../config/index.js';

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
    .option('--body <body>', 'Task description (plain text, for backward compatibility)')
    .option('--labels <labels>', 'Comma-separated labels')
    .option('--acceptance-criteria <criteria>', 'Acceptance criteria (comma-separated or JSON array)')
    .option('--requirements <requirements>', 'Requirements/dependencies')
    .option('--implementation-notes <notes>', 'Implementation notes')
    .option('--complexity <complexity>', 'Estimated complexity/effort')
    .option('--interactive', 'Enable interactive prompts for structured task details')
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
          
          // Parse acceptance criteria (supports comma-separated or JSON array)
          let acceptanceCriteria: string[] | undefined;
          if (options.acceptanceCriteria) {
            try {
              // Try parsing as JSON first
              const parsed = JSON.parse(options.acceptanceCriteria);
              if (Array.isArray(parsed)) {
                // Filter out empty strings and trim
                acceptanceCriteria = parsed
                  .map(c => typeof c === 'string' ? c.trim() : String(c).trim())
                  .filter(c => c.length > 0);
              } else if (typeof parsed === 'string' && parsed.trim().length > 0) {
                acceptanceCriteria = [parsed.trim()];
              } else {
                // Invalid JSON structure, treat as comma-separated
                acceptanceCriteria = options.acceptanceCriteria.split(',').map(c => c.trim()).filter(Boolean);
              }
            } catch {
              // If not JSON, treat as comma-separated
              acceptanceCriteria = options.acceptanceCriteria.split(',').map(c => c.trim()).filter(Boolean);
            }
            
            // Ensure we have valid criteria
            if (acceptanceCriteria && acceptanceCriteria.length === 0) {
              acceptanceCriteria = undefined;
            }
          }

          // Collect structured task details
          let taskDetails: {
            description?: string;
            acceptanceCriteria?: string[];
            requirements?: string;
            implementationNotes?: string;
            complexity?: string;
          } = {};

          // Determine if we should use interactive prompts
          // Prompt if: --interactive flag is set, OR title is provided without any structured options
          const hasStructuredOptions = options.acceptanceCriteria || options.requirements || 
                                       options.implementationNotes || options.complexity;
          const shouldPrompt = options.interactive || 
            (options.title && !options.body && !hasStructuredOptions);

          if (shouldPrompt) {
            formatInfo('Collecting structured task details...');
            
            const prompts = await inquirer.prompt([
              {
                type: 'input',
                name: 'description',
                message: 'Task description:',
                default: options.body || '',
                validate: (input) => input.trim().length > 0 || 'Description is required',
              },
              {
                type: 'input',
                name: 'acceptanceCriteria',
                message: 'Acceptance criteria (comma-separated, or press Enter to skip):',
                default: acceptanceCriteria?.join(', ') || '',
                filter: (input) => {
                  if (!input || !input.trim()) return [];
                  return input.split(',').map(c => c.trim()).filter(Boolean);
                },
              },
              {
                type: 'input',
                name: 'requirements',
                message: 'Requirements/dependencies (press Enter to skip):',
                default: options.requirements || '',
              },
              {
                type: 'input',
                name: 'implementationNotes',
                message: 'Implementation notes (press Enter to skip):',
                default: options.implementationNotes || '',
              },
              {
                type: 'input',
                name: 'complexity',
                message: 'Estimated complexity/effort (e.g., "Small", "Medium", "Large", press Enter to skip):',
                default: options.complexity || '',
              },
            ]);

            taskDetails = {
              description: prompts.description,
              acceptanceCriteria: prompts.acceptanceCriteria.length > 0 ? prompts.acceptanceCriteria : undefined,
              requirements: prompts.requirements || undefined,
              implementationNotes: prompts.implementationNotes || undefined,
              complexity: prompts.complexity || undefined,
            };
          } else {
            // Use provided options - handle backward compatibility
            // If body is provided without structured fields, use it as body (backward compatibility)
            // If structured fields are provided, use body as description
            if (options.body && !hasStructuredOptions) {
              // Backward compatibility: use body as-is
              taskDetails = {
                description: undefined, // Don't pass description when using legacy body
                acceptanceCriteria,
                requirements: options.requirements,
                implementationNotes: options.implementationNotes,
                complexity: options.complexity,
              };
            } else {
              // Use structured fields, with body as description if provided
              taskDetails = {
                description: options.body,
                acceptanceCriteria,
                requirements: options.requirements,
                implementationNotes: options.implementationNotes,
                complexity: options.complexity,
              };
            }
          }

          result = await githubProjectBacklogService.createIssueAndAddToBacklog({
            projectNumber,
            projectOwner,
            repo,
            issueNumber: 0, // Auto-assigned
            title: options.title,
            // Pass body only for backward compatibility when not using structured fields
            body: (shouldPrompt || hasStructuredOptions) ? undefined : options.body,
            labels: options.labels ? options.labels.split(',') : undefined,
            ...taskDetails,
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
        } catch (error) {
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
              validate: (input) => input.trim().length > 0 || 'Please provide a task description',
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

        // Step 4: Use AI to verify and refine the idea with codebase context (interactive if needed)
        formatInfo('\n🤖 AI Agent is analyzing your idea with codebase knowledge...\n');
        
        let currentIdea = userIdea;
        let clarificationNeeded = true;
        let conversationHistory = '';
        const maxClarificationRounds = 3;
        let clarificationRound = 0;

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
1. Analyze if the user's idea is CLEAR and ACTIONABLE based on the codebase context
2. If the idea is UNCLEAR or MISSING CRITICAL DETAILS, ask SPECIFIC clarifying questions (1-2 questions max)
3. If the idea is CLEAR, provide a final summary with:
   - A clear, concise task title (max 80 characters)
   - A detailed description that references the codebase structure
   - Suggested file locations or patterns based on existing code structure
   - Suggested labels (if applicable)
   - Any important notes, dependencies, or considerations specific to this codebase

**DECISION RULES:**
- If idea is vague (e.g., "add feature", "fix bug", "improve something") → ASK for clarification
- If idea lacks technical details (e.g., no mention of where/how to implement) → ASK for clarification
- If idea is clear and specific → Provide FINAL_SUMMARY

**OUTPUT FORMAT:**

If clarification is needed, respond with:
NEED_CLARIFICATION:
Question: [your specific clarifying question based on codebase context]

If idea is clear, respond with:
FINAL_SUMMARY:
Title: [task title]
Description: [detailed description with codebase-specific details]
Suggested Files/Locations: [suggested file paths or directories based on codebase structure]
Labels: [comma-separated labels or "none"]
Notes: [any important notes, dependencies, or codebase-specific considerations]

Analyze the idea and respond accordingly.`;

          const aiResponse = await cursorAgentService.spawnAgentAndCollectResponse(
            verificationPrompt,
            workspacePath,
            {
              mode: 'ask', // Use 'ask' mode for interactive clarification
              timeout: 300000, // 5 minutes
              model: config.model, // Use MODEL from environment variable
            }
          );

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
          
          // Check for final summary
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
                validate: (input) => input.trim().length > 0 || 'Please provide an answer',
              },
            ]);

            // Update conversation history and current idea
            conversationHistory += `\nAI Question: ${question}\nUser Answer: ${answer}\n`;
            currentIdea = `${currentIdea}\n\nAdditional context: ${answer}`;
            
            formatInfo('🔄 Continuing analysis with additional information...\n');
          } else if (finalSummaryMatch) {
            // Idea is clear - extract summary
            clarificationNeeded = false;
            
            // Extract final summary
            taskTitle = finalSummaryMatch[1].trim();
            taskDescription = finalSummaryMatch[2].trim();
            suggestedFiles = finalSummaryMatch[3]?.trim() || '';
            const labelsStr = finalSummaryMatch[4].trim();
            if (labelsStr && labelsStr.toLowerCase() !== 'none') {
              taskLabels = labelsStr.split(',').map(l => l.trim()).filter(Boolean);
            }
            taskNotes = finalSummaryMatch[5].trim();
          } else {
            // Fallback: try to extract summary or ask for clarification
            formatInfo('⚠️  Could not parse AI response clearly. Proceeding with extracted information...');
            clarificationNeeded = false;
            
            // Try to extract title and description from response
            const lines = responseText.split('\n').filter(l => l.trim());
            taskTitle = lines.find(l => l.toLowerCase().includes('title:'))?.replace(/title:/i, '').trim() || 
                       lines[0].substring(0, 80) || userIdea;
            taskDescription = responseText.substring(0, 2000) || userIdea;
          }
        }

        // If still need clarification after max rounds, use fallback
        if (clarificationNeeded) {
          formatInfo(`\n⚠️  Reached maximum clarification rounds (${maxClarificationRounds}). Using available information...`);
          taskTitle = currentIdea.substring(0, 80) || userIdea;
          taskDescription = currentIdea;
        }

        // Step 5: Task details are already extracted in the loop above
        // Variables are already set from the loop

        // Enhance description with codebase context if available
        if (codebaseContext && codebaseContext !== 'Codebase analysis unavailable') {
          const codebaseInfo = `\n\n## Codebase Context\n\n${codebaseContext}`;
          taskDescription += codebaseInfo;
        }

        // Add suggested files if available
        if (suggestedFiles) {
          taskDescription += `\n\n## Suggested Implementation Locations\n\n${suggestedFiles}`;
        }

        // Step 6: Display task summary and ask user to confirm
        formatSection('📋 Task Summary');
        console.log(`Title: ${taskTitle}`);
        console.log(`Description: ${taskDescription.substring(0, 300)}${taskDescription.length > 300 ? '...' : ''}`);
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
          body: taskDescription + (taskNotes ? `\n\n**Notes:**\n${taskNotes}` : ''),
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
