/**
 * Agent CLI Commands
 */

import { Command } from 'commander';
import inquirer from 'inquirer';
import * as path from 'path';
import { agentService } from '../../services/agent.service.js';
import { todoService } from '../../services/todo.service.js';
import { formatTable, formatSuccess, formatError, formatInfo, formatSection, formatJSON, formatWarning } from '../utils/output.js';
import { selectProject, selectAgent } from '../utils/prompts.js';
import { defaultAgentConfigs, type AgentConfig } from '../../config/agent-defaults.config.js';
import type { CreateAgentInput } from '../../database/repositories/agent.repository.js';
import type { TodoStatus } from '../../database/repositories/todo.repository.js';
import { cursorAgentService } from '../../services/cursor-agent.service.js';
import { analyzeCodebase } from '../../services/codebase-analysis.service.js';
import { projectService } from '../../services/project.service.js';
import { buildPromptContext } from '../../utils/prompt-context-builder.js';
import { config } from '../../config/index.js';

export function registerAgentCommands(program: Command) {
  const agentCmd = program
    .command('agent')
    .description('Manage agents')
    .alias('a');

  // List agents
  agentCmd
    .command('list')
    .description('List agents')
    .alias('ls')
    .option('--workspace <path>', 'Workspace path')
    .option('--all', 'Show disabled agents')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const agents = await agentService.getAgents(workspacePath, !options.all);

        if (options.json) {
          console.log(JSON.stringify(agents, null, 2));
          return;
        }

        formatSection('Agents');
        if (agents.length === 0) {
          formatInfo('No agents found');
          return;
        }

        const tableData = agents.map((agent) => ({
          Type: agent.type,
          Name: agent.name,
          Status: agent.enabled ? 'Enabled' : 'Disabled',
          Specializations: agent.specializations.slice(0, 2).join(', '),
          'File Patterns': agent.filePatterns.length,
        }));

        formatTable(tableData, ['Type', 'Name', 'Status', 'Specializations', 'File Patterns']);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Show agent
  agentCmd
    .command('show')
    .description('Show agent details')
    .argument('[agent-id]', 'Agent ID or type')
    .option('--workspace <path>', 'Workspace path')
    .option('--json', 'Output as JSON')
    .option('--with-todos', 'Show todos assigned to agent')
    .action(async (agentId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        let agent;
        if (agentId) {
          // Try as ID first, then as type
          agent = await agentService.getAgent(workspacePath, agentId);
          if (!agent) {
            agent = await agentService.getAgentByType(workspacePath, agentId);
          }
        } else {
          const agents = await agentService.getAgents(workspacePath);
          const selectedId = await selectAgent(workspacePath, agents);
          if (selectedId) {
            agent = await agentService.getAgent(workspacePath, selectedId);
          }
        }

        if (!agent) {
          formatError('Agent not found');
          process.exit(1);
        }

        // Get todo stats
        const todoStats = await todoService.getAgentTodoStats(workspacePath, agent.id);

        if (options.json) {
          const output: Record<string, unknown> = { ...agent };
          if (options.withTodos) {
            const todos = await todoService.getTodosByAgent(workspacePath, agent.id);
            output.todos = todos;
          }
          output.todoStats = todoStats;
          console.log(JSON.stringify(output, null, 2));
          return;
        }

        formatSection('Agent Details');
        console.log(`ID: ${agent.id}`);
        console.log(`Type: ${agent.type}`);
        console.log(`Name: ${agent.name}`);
        console.log(`Description: ${agent.description || '-'}`);
        console.log(`Status: ${agent.enabled ? 'Enabled' : 'Disabled'}`);
        console.log(`Specializations: ${agent.specializations.join(', ')}`);
        console.log(`Labels: ${agent.labels.join(', ')}`);
        console.log(`File Patterns: ${agent.filePatterns.length}`);
        console.log(`File Mappings: ${agent.fileMappings.length}`);
        console.log(`Max Concurrent Tasks: ${agent.limitsConfig.maxConcurrentTasks}`);
        console.log(`Timeout: ${agent.limitsConfig.timeout / 1000}s`);
        
        // Show todo summary
        formatSection('Todo Summary');
        console.log(`Pending: ${todoStats.pending}`);
        console.log(`In Progress: ${todoStats.in_progress}`);
        console.log(`Completed: ${todoStats.completed}`);
        console.log(`Blocked: ${todoStats.blocked}`);

        // Show todos if requested
        if (options.withTodos) {
          const todos = await todoService.getTodosByAgent(workspacePath, agent.id);
          if (todos.length === 0) {
            formatInfo('\nNo todos assigned to this agent');
          } else {
            formatSection('Todos');
            const tableData = todos.map((todo) => ({
              ID: todo.id.length > 12 ? todo.id.substring(0, 12) + '...' : todo.id,
              Title: (todo.title || '').length > 40 ? (todo.title || '').substring(0, 40) + '...' : (todo.title || ''),
              Status: todo.status,
              Priority: todo.priority,
              Task: todo.taskId.length > 12 ? todo.taskId.substring(0, 12) + '...' : todo.taskId,
            }));
            formatTable(tableData, ['ID', 'Title', 'Status', 'Priority', 'Task']);
          }
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // List agent todos
  agentCmd
    .command('todos')
    .description('List todos assigned to an agent')
    .argument('<agent-id>', 'Agent ID or type')
    .option('--workspace <path>', 'Workspace path')
    .option('--status <status>', 'Filter by status (pending, in_progress, completed, blocked)')
    .option('--json', 'Output as JSON')
    .action(async (agentId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        // Get agent
        let agent = await agentService.getAgent(workspacePath, agentId);
        if (!agent) {
          agent = await agentService.getAgentByType(workspacePath, agentId);
        }

        if (!agent) {
          formatError('Agent not found');
          process.exit(1);
        }

        // Validate status filter if provided
        let statusFilter: TodoStatus | undefined;
        if (options.status) {
          const validStatuses: TodoStatus[] = ['pending', 'in_progress', 'completed', 'blocked'];
          if (!validStatuses.includes(options.status as TodoStatus)) {
            formatError(`Invalid status: ${options.status}. Must be one of: ${validStatuses.join(', ')}`);
            process.exit(1);
          }
          statusFilter = options.status as TodoStatus;
        }

        // Get todos
        const todos = await todoService.getTodosByAgent(workspacePath, agent.id, statusFilter);

        if (options.json) {
          console.log(JSON.stringify(todos, null, 2));
          return;
        }

        formatSection(`Todos for ${agent.name} (${agent.id})`);
        if (todos.length === 0) {
          formatInfo('No todos found');
          return;
        }

        const tableData = todos.map((todo) => ({
          ID: todo.id.length > 12 ? todo.id.substring(0, 12) + '...' : todo.id,
          Title: (todo.title || '').length > 40 ? (todo.title || '').substring(0, 40) + '...' : (todo.title || ''),
          Status: todo.status,
          Priority: todo.priority,
          Task: todo.taskId.length > 12 ? todo.taskId.substring(0, 12) + '...' : todo.taskId,
        }));

        formatTable(tableData, ['ID', 'Title', 'Status', 'Priority', 'Task']);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Enable/disable agent
  agentCmd
    .command('enable')
    .description('Enable an agent')
    .argument('[agent-id]', 'Agent ID')
    .option('--workspace <path>', 'Workspace path')
    .action(async (agentId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        if (!agentId) {
          const agents = await agentService.getAgents(workspacePath, false);
          const selectedId = await selectAgent(workspacePath, agents);
          if (selectedId) {
            agentId = selectedId;
          }
        }

        if (!agentId) {
          formatError('No agent selected');
          process.exit(1);
        }

        await agentService.setAgentEnabled(workspacePath, agentId, true);
        formatSuccess(`Agent ${agentId} enabled`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  agentCmd
    .command('disable')
    .description('Disable an agent')
    .argument('[agent-id]', 'Agent ID')
    .option('--workspace <path>', 'Workspace path')
    .action(async (agentId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        if (!agentId) {
          const agents = await agentService.getAgents(workspacePath, true);
          const selectedId = await selectAgent(workspacePath, agents);
          if (selectedId) {
            agentId = selectedId;
          }
        }

        if (!agentId) {
          formatError('No agent selected');
          process.exit(1);
        }

        await agentService.setAgentEnabled(workspacePath, agentId, false);
        formatSuccess(`Agent ${agentId} disabled`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Check MCP tool availability
  agentCmd
    .command('check-mcp')
    .description('Check MCP tool availability for agents')
    .option('--workspace <path>', 'Workspace path')
    .option('--server <name>', 'MCP server name (e.g., github)', 'github')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        const { verifyGitHubMCPTools } = await import('../../services/mcp-verification.service.js');
        
        formatSection('MCP Tool Availability Check');
        formatInfo(`Server: ${options.server}`);
        formatInfo(`Workspace: ${workspacePath}\n`);

        const result = await verifyGitHubMCPTools(workspacePath);

        if (options.json) {
          formatJSON(result);
          return;
        }

        // Display status
        if (result.available) {
          formatSuccess('All required MCP tools are available');
        } else {
          formatError('Some required MCP tools are missing');
        }

        console.log('');

        // Display required tools
        formatSection('Required Tools');
        const requiredTools = [
          'mcp_github_pull_request_read',
          'mcp_github_pull_request_review_write',
          'mcp_github_add_comment_to_pending_review',
        ];

        const toolStatus = requiredTools.map(tool => {
          const isAvailable = result.availableTools.includes(tool) || 
                              !result.missingTools.includes(tool);
          return {
            Tool: tool,
            Status: isAvailable ? '✅ Available' : '❌ Missing',
          };
        });

        formatTable(toolStatus, ['Tool', 'Status']);

        // Display available tools
        if (result.availableTools.length > 0) {
          console.log('');
          formatSection('Available Tools');
          result.availableTools.forEach(tool => {
            formatInfo(`  ✅ ${tool}`);
          });
        }

        // Display missing tools
        if (result.missingTools.length > 0) {
          console.log('');
          formatSection('Missing Tools');
          result.missingTools.forEach(tool => {
            formatError(`  ❌ ${tool}`);
          });
        }

        // Display error if any
        if (result.error) {
          console.log('');
          formatSection('Error');
          formatError(result.error);
        }

        // Display details
        if (result.details) {
          console.log('');
          formatSection('Details');
          console.log(`  Server: ${result.details.serverName}`);
          console.log(`  Available Tools: ${result.details.toolCount}/${result.details.requiredToolCount}`);
        }

        // Display recommendations
        console.log('');
        formatSection('Recommendations');
        if (result.available) {
          formatSuccess('All required tools are available. Agents can submit PR reviews via MCP.');
        } else {
          formatWarning('Some required tools are missing. Agents will fall back to manual submission.');
          console.log('');
          console.log('To fix:');
          console.log('  1. Ensure GitHub CLI is installed: gh --version');
          console.log('  2. Authenticate GitHub CLI: gh auth login');
          console.log('  3. Verify Cursor has MCP servers configured');
          console.log('  4. Check that agent has access to MCP tools');
        }

        // Exit with appropriate code
        if (!result.available) {
          process.exit(1);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Ask agent a question in workspace (codebase + optional KB context)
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

        // Build codebase context (reuse smart-add pattern; non-fatal on error)
        formatInfo('Analyzing codebase...');
        let codebaseContext = '';
        try {
          const codebaseAnalysis = await analyzeCodebase(workspacePath);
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
          const keyDeps = codebaseAnalysis.dependencies.backend
            .filter((dep) => !dep.startsWith('@types/') && !dep.includes('test') && dep.length < 30)
            .slice(0, 15);
          if (keyDeps.length > 0) {
            contextParts.push(`- Key Dependencies: ${keyDeps.join(', ')}`);
          }
          if (codebaseAnalysis.structure.length > 0) {
            contextParts.push(`- Project Structure: ${codebaseAnalysis.structure.slice(0, 10).join(', ')}`);
          }
          if (codebaseAnalysis.filePatterns.backend.length > 0) {
            contextParts.push(`- Backend Files: ${codebaseAnalysis.filePatterns.backend.length} files detected`);
          }
          if (codebaseAnalysis.filePatterns.frontend.length > 0) {
            contextParts.push(`- Frontend Files: ${codebaseAnalysis.filePatterns.frontend.length} files detected`);
          }
          codebaseContext = contextParts.join('\n');
          formatInfo('Codebase analysis complete.\n');
        } catch {
          formatInfo('Could not analyze codebase; continuing without codebase context.\n');
          codebaseContext = 'Codebase analysis unavailable.';
        }

        // Optional: inject KB/learned context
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
              if (contextBlock) {
                formatInfo('Injected learned context (rules, skills, KB).\n');
              }
            }
          } catch {
            // Non-fatal: continue without KB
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
          timeout: 300000, // 5 minutes
          model: config.model,
        });

        const responseText = typeof aiResponse === 'string' ? aiResponse : aiResponse.text;
        console.log(responseText);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Create agent
  agentCmd
    .command('create')
    .description('Create a new agent (interactive)')
    .alias('add')
    .option('--workspace <path>', 'Workspace path')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        formatSection('Create New Agent');
        formatInfo('This will guide you through creating a new agent.\n');

        // Step 1: Select agent type or create custom
        const { agentTypeChoice } = await inquirer.prompt([
          {
            type: 'list',
            name: 'agentTypeChoice',
            message: 'Select agent type or create custom:',
            choices: [
              { name: 'Use predefined type (backend, frontend, qa, etc.)', value: 'predefined' },
              { name: 'Create custom agent type', value: 'custom' },
            ],
          },
        ]);

        let agentType: string;
        let defaultConfig: AgentConfig | null = null;

        if (agentTypeChoice === 'predefined') {
          const { selectedType } = await inquirer.prompt([
            {
              type: 'list',
              name: 'selectedType',
              message: 'Select predefined agent type:',
              choices: Object.keys(defaultAgentConfigs).map((type) => ({
                name: `${type} - ${defaultAgentConfigs[type].name}`,
                value: type,
              })),
            },
          ]);
          agentType = selectedType;
          defaultConfig = defaultAgentConfigs[selectedType];
        } else {
          const { customType } = await inquirer.prompt([
            {
              type: 'input',
              name: 'customType',
              message: 'Enter agent type (e.g., "mobile", "ai", "security"):',
              validate: (input: string) => {
                if (!input.trim()) {
                  return 'Agent type is required';
                }
                if (!/^[a-z0-9-]+$/.test(input.trim())) {
                  return 'Agent type must contain only lowercase letters, numbers, and hyphens';
                }
                return true;
              },
            },
          ]);
          agentType = customType.trim();
        }

        // Step 2: Agent name
        const { agentName } = await inquirer.prompt([
          {
            type: 'input',
            name: 'agentName',
            message: 'Agent name:',
            default: defaultConfig?.name || `${agentType.charAt(0).toUpperCase() + agentType.slice(1)} Agent`,
            validate: (input: string) => {
              if (!input.trim()) {
                return 'Agent name is required';
              }
              return true;
            },
          },
        ]);

        // Step 3: Description
        const { description } = await inquirer.prompt([
          {
            type: 'input',
            name: 'description',
            message: 'Agent description:',
            default: defaultConfig?.description || `Agent for ${agentType} tasks`,
          },
        ]);

        // Step 4: Specializations
        const { specializationsInput } = await inquirer.prompt([
          {
            type: 'input',
            name: 'specializationsInput',
            message: 'Specializations (comma-separated):',
            default: defaultConfig?.specializations?.join(', ') || agentType,
            validate: (input: string) => {
              if (!input.trim()) {
                return 'At least one specialization is required';
              }
              return true;
            },
          },
        ]);
        const specializations = specializationsInput
          .split(',')
          .map((s: string) => s.trim())
          .filter((s: string) => s.length > 0);

        // Step 5: File patterns
        const { filePatternsInput } = await inquirer.prompt([
          {
            type: 'input',
            name: 'filePatternsInput',
            message: 'File patterns (comma-separated, e.g., "**/*.ts", "**/api/**"):',
            default: defaultConfig?.filePatterns?.join(', ') || '**/*',
          },
        ]);
        const filePatterns = filePatternsInput
          .split(',')
          .map((p: string) => p.trim())
          .filter((p: string) => p.length > 0);

        // Step 6: Labels
        const { labelsInput } = await inquirer.prompt([
          {
            type: 'input',
            name: 'labelsInput',
            message: 'Labels (comma-separated):',
            default: defaultConfig?.labels?.join(', ') || agentType,
          },
        ]);
        const labels = labelsInput
          .split(',')
          .map((l: string) => l.trim())
          .filter((l: string) => l.length > 0);

        // Step 7: Capabilities
        const { capabilities } = await inquirer.prompt([
          {
            type: 'checkbox',
            name: 'capabilities',
            message: 'Select capabilities:',
            choices: [
              { name: 'Can Read Files', value: 'canRead', checked: defaultConfig?.capabilities?.canRead ?? true },
              { name: 'Can Write Files', value: 'canWrite', checked: defaultConfig?.capabilities?.canWrite ?? true },
              { name: 'Can Test', value: 'canTest', checked: defaultConfig?.capabilities?.canTest ?? false },
              { name: 'Can Review', value: 'canReview', checked: defaultConfig?.capabilities?.canReview ?? false },
              { name: 'Can Deploy', value: 'canDeploy', checked: defaultConfig?.capabilities?.canDeploy ?? false },
            ],
          },
        ]);

        const capabilitiesObj = {
          canRead: capabilities.includes('canRead'),
          canWrite: capabilities.includes('canWrite'),
          canTest: capabilities.includes('canTest'),
          canReview: capabilities.includes('canReview'),
          canDeploy: capabilities.includes('canDeploy'),
        };

        // Step 8: Limits
        const { maxConcurrentTasks } = await inquirer.prompt([
          {
            type: 'number',
            name: 'maxConcurrentTasks',
            message: 'Max concurrent tasks:',
            default: defaultConfig?.limits?.maxConcurrentTasks || 5,
            validate: (input: number) => {
              if (input < 1 || input > 20) {
                return 'Max concurrent tasks must be between 1 and 20';
              }
              return true;
            },
          },
        ]);

        const { timeoutMinutes } = await inquirer.prompt([
          {
            type: 'number',
            name: 'timeoutMinutes',
            message: 'Timeout (minutes):',
            default: defaultConfig?.limits?.timeout ? Math.round(defaultConfig.limits.timeout / 60000) : 60,
            validate: (input: number) => {
              if (input < 1 || input > 120) {
                return 'Timeout must be between 1 and 120 minutes';
              }
              return true;
            },
          },
        ]);

        // Step 9: Enabled status
        const { enabled } = await inquirer.prompt([
          {
            type: 'confirm',
            name: 'enabled',
            message: 'Enable agent immediately?',
            default: true,
          },
        ]);

        // Build prompt config from default or create basic one
        const promptConfig = defaultConfig?.prompt || {
          systemPrompt: `You are a ${agentName}. ${description}`,
          focusInstructions: [`Focus on ${agentType} tasks`, 'Follow best practices'],
          contextInstructions: ['Review related code', 'Check project structure'],
        };

        // Build validation config
        const validationConfig = defaultConfig?.validation || {
          mustCompile: true,
          linting: true,
        };

        // Build limits config
        const limitsConfig = {
          maxConcurrentTasks,
          timeout: timeoutMinutes * 60 * 1000, // Convert to milliseconds
        };

        // Create agent input
        const agentInput: CreateAgentInput = {
          type: agentType,
          name: agentName.trim(),
          description: description.trim() || null,
          enabled,
          capabilities: capabilitiesObj,
          specializations,
          filePatterns,
          fileMappings: [], // Empty by default, can be added later
          labels,
          promptConfig,
          validationConfig,
          limitsConfig,
          projectId: '', // Will be set by service
        };

        // Create agent
        formatInfo('\nCreating agent...');
        const agent = await agentService.createAgent(workspacePath, agentInput);

        formatSuccess(`\n✅ Agent created successfully!`);
        formatInfo(`   ID: ${agent.id}`);
        formatInfo(`   Type: ${agent.type}`);
        formatInfo(`   Name: ${agent.name}`);
        formatInfo(`   Status: ${agent.enabled ? 'Enabled' : 'Disabled'}`);
        formatInfo(`\nYou can now use this agent for task assignment.`);
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Complex workflow command
  agentCmd
    .command('complex-workflow')
    .description('Run complex multi-agent workflow (planner → implementer → verifier → QA → security)')
    .alias('cw')
    .argument('<task-id>', 'Task ID to process')
    .option('--workspace <path>', 'Workspace path')
    .option('--skip-planner', 'Skip planning stage')
    .option('--skip-verifier', 'Skip verification stage')
    .option('--skip-qa', 'Skip QA stage')
    .option('--skip-security', 'Skip security review (not recommended)')
    .option('--json', 'Output as JSON')
    .action(async (taskId, options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        formatSection('Complex Multi-Agent Workflow');
        formatInfo(`Task ID: ${taskId}`);
        formatInfo(`Workspace: ${workspacePath}\n`);

        // Import and run complex workflow
        // Use file:// URL for dynamic import with tsx
        const scriptPath = path.resolve(process.cwd(), 'scripts', 'complex-workflow.ts');
        const scriptUrl = `file://${scriptPath}`;
        const { runComplexWorkflow } = await import(scriptUrl);
        
        const workflowOptions = {
          skipPlanner: options.skipPlanner || false,
          skipVerifier: options.skipVerifier || false,
          skipQA: options.skipQa || false,
          skipSecurity: options.skipSecurity || false,
        };

        if (workflowOptions.skipSecurity) {
          formatWarning('⚠️  Security review is being skipped. This is not recommended for production code.\n');
        }

        const result = await runComplexWorkflow(workspacePath, taskId, workflowOptions);

        if (options.json) {
          console.log(JSON.stringify(result, null, 2));
          return;
        }

        // Display results
        if (result.success) {
          formatSuccess('\n✅ Complex workflow completed successfully!');
          
          if (result.results.planner) {
            console.log('\n📋 Planning:');
            console.log(`   Status: ${result.results.planner.success ? '✅ Success' : '❌ Failed'}`);
            if (result.results.planner.plan) {
              console.log(`   Plan: ${result.results.planner.plan.substring(0, 100)}...`);
            }
          }

          if (result.results.implementer) {
            console.log('\n💻 Implementation:');
            console.log(`   Status: ${result.results.implementer.success ? '✅ Success' : '❌ Failed'}`);
            console.log(`   Changes: ${result.results.implementer.changes.length}`);
          }

          if (result.results.verifier) {
            console.log('\n✅ Verification:');
            console.log(`   Status: ${result.results.verifier.success ? '✅ Passed' : '⚠️  Issues found'}`);
            if (result.results.verifier.issues.length > 0) {
              console.log(`   Issues: ${result.results.verifier.issues.join(', ')}`);
            }
          }

          if (result.results.qa) {
            console.log('\n🧪 QA:');
            console.log(`   Status: ${result.results.qa.success ? '✅ Success' : '❌ Failed'}`);
            if (result.results.qa.testResults) {
              console.log(`   Results: ${result.results.qa.testResults.substring(0, 100)}...`);
            }
          }

          if (result.results.security) {
            console.log('\n🔒 Security:');
            console.log(`   Status: ${result.results.security.success ? '✅ Passed' : '⚠️  Vulnerabilities found'}`);
            if (result.results.security.vulnerabilities.length > 0) {
              console.log(`   Vulnerabilities: ${result.results.security.vulnerabilities.length}`);
              result.results.security.vulnerabilities.forEach((v: string) => console.log(`     - ${v}`));
            }
            if (result.results.security.recommendations.length > 0) {
              console.log(`   Recommendations: ${result.results.security.recommendations.length}`);
              result.results.security.recommendations.forEach((r: string) => console.log(`     - ${r}`));
            }
          }
        } else {
          formatError(`\n❌ Workflow failed at stage: ${result.stage}`);
          if (result.error) {
            formatError(`Error: ${result.error}`);
          }
          process.exit(1);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });

  // Add default agents command
  agentCmd
    .command('add-default')
    .description('Add default agent configurations (planner, implementer, verifier, QA, security)')
    .alias('add-defaults')
    .option('--workspace <path>', 'Workspace path')
    .option('--types <types>', 'Comma-separated list of agent types to add (default: all)', 'planner,implementer,verifier,qa,security')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      try {
        const workspacePath = options.workspace || (await selectProject());
        if (!workspacePath) {
          formatError('No project selected');
          process.exit(1);
        }

        formatSection('Adding Default Agents');
        formatInfo(`Workspace: ${workspacePath}\n`);

        const typesToAdd = options.types.split(',').map((t: string) => t.trim());
        const availableTypes = ['planner', 'implementer', 'verifier', 'qa', 'security'];
        const validTypes = typesToAdd.filter((t: string) => availableTypes.includes(t));

        if (validTypes.length === 0) {
          formatError('No valid agent types specified');
          process.exit(1);
        }

        formatInfo(`Adding agents: ${validTypes.join(', ')}\n`);

        const results: { type: string; status: string; agentId?: string; error?: string; reason?: string }[] = [];

        for (const agentType of validTypes) {
          try {
            // Check if agent already exists
            const existingAgent = await agentService.getAgentByType(workspacePath, agentType);
            if (existingAgent) {
              formatWarning(`⚠️  Agent type '${agentType}' already exists, skipping...`);
              results.push({ type: agentType, status: 'skipped', reason: 'already exists' });
              continue;
            }

            // Get default config
            const defaultConfig = defaultAgentConfigs[agentType];
            if (!defaultConfig) {
              formatWarning(`⚠️  No default config for '${agentType}', skipping...`);
              results.push({ type: agentType, status: 'skipped', reason: 'no default config' });
              continue;
            }

            // Create agent input
            const agentInput: CreateAgentInput = {
              type: defaultConfig.type,
              name: defaultConfig.name,
              description: defaultConfig.description,
              enabled: true,
              capabilities: defaultConfig.capabilities,
              specializations: defaultConfig.specializations,
              filePatterns: defaultConfig.filePatterns,
              fileMappings: [],
              labels: defaultConfig.labels,
              promptConfig: defaultConfig.prompt,
              validationConfig: defaultConfig.validation,
              limitsConfig: defaultConfig.limits,
              projectId: '', // Will be set by service
            };

            // Create agent
            const agent = await agentService.createAgent(workspacePath, agentInput);
            formatSuccess(`✅ Created ${agent.name} (${agent.type})`);
            results.push({ type: agentType, status: 'created', agentId: agent.id });
} catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        formatError(`❌ Failed to create ${agentType}: ${msg}`);
            results.push({ type: agentType, status: 'failed', error: msg });
          }
        }

        if (options.json) {
          console.log(JSON.stringify(results, null, 2));
          return;
        }

        formatSection('Summary');
        const created = results.filter(r => r.status === 'created').length;
        const skipped = results.filter(r => r.status === 'skipped').length;
        const failed = results.filter(r => r.status === 'failed').length;

        formatInfo(`Created: ${created}`);
        formatInfo(`Skipped: ${skipped}`);
        if (failed > 0) {
          formatError(`Failed: ${failed}`);
        }

        if (created > 0) {
          formatSuccess(`\n✅ Successfully added ${created} default agent(s)!`);
          formatInfo(`\nYou can now use: npm run cli agent complex-workflow <task-id>`);
        }
      } catch (error: unknown) {
        formatError(error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
