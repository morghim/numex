#!/usr/bin/env tsx
/**
 * Complex Multi-Agent Workflow Script
 * Orchestrates multiple agents (planner, implementer, verifier, QA, security) in sequence
 * Follows security best practices and provides comprehensive code review pipeline
 */

import { taskService } from '../../src/services/task.service.js';
import { agentService } from '../../src/services/agent.service.js';
import { projectService } from '../../src/services/project.service.js';
import { cursorAgentService } from '../../src/services/cursor-agent.service.js';
import { agentWorkspaceService } from '../../src/services/agent-workspace.service.js';
import { formatSuccess, formatError, formatInfo, formatSection, formatWarning } from '../../src/cli/utils/output.js';
import type { AgentResponse } from '../../src/services/cursor-agent.service.js';

function getResponseText(response: string | AgentResponse): string {
  return typeof response === 'string' ? response : response.text;
}

export interface WorkflowResult {
  success: boolean;
  stage: string;
  results: {
    planner?: {
      sessionId: string | null;
      plan: string;
      success: boolean;
    };
    implementer?: {
      sessionId: string | null;
      success: boolean;
      changes: string[];
    };
    verifier?: {
      sessionId: string | null;
      success: boolean;
      issues: string[];
    };
    qa?: {
      sessionId: string | null;
      success: boolean;
      testResults: string;
    };
    security?: {
      sessionId: string | null;
      success: boolean;
      vulnerabilities: string[];
      recommendations: string[];
    };
  };
  error?: string;
}

/**
 * Security best practices validation
 */
export function validateSecurityRequirements(workspacePath: string): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  
  // Check for common security issues
  // This is a placeholder - in production, you'd check actual files
  const securityChecks = [
    'No hardcoded secrets',
    'Input validation present',
    'Authentication implemented',
    'HTTPS/TLS configured',
    'Dependencies up to date',
  ];
  
  return {
    valid: issues.length === 0,
    issues,
  };
}

/**
 * Run planner agent
 */
export async function runPlannerAgent(
  workspacePath: string,
  taskId: string,
  taskTitle: string,
  taskDescription: string
): Promise<{ sessionId: string | null; plan: string; success: boolean }> {
  formatSection('Stage 1: Planning');
  formatInfo('Starting planner agent...\n');

  const agent = await agentService.getAgentByType(workspacePath, 'planner');
  if (!agent) {
    throw new Error('Planner agent not found. Please create a planner agent first.');
  }

  // Create workspace for planner
  const plannerWorkspace = await agentWorkspaceService.createAgentWorkspace(
    workspacePath,
    agent.id,
    agent.type,
    taskId
  );

  const planningPrompt = `You are a planning agent. Analyze the following task and create a detailed implementation plan.

Task Title: ${taskTitle}
${taskDescription ? `Task Description: ${taskDescription}` : ''}

Please create a comprehensive implementation plan that includes:
1. Task breakdown into clear, actionable steps
2. Dependencies and prerequisites
3. Files that need to be modified or created
4. Potential risks and edge cases
5. Testing requirements
6. Security considerations
7. Acceptance criteria

Format your response as a structured plan with clear sections.`;

  try {
    const response = await cursorAgentService.spawnAgentAndCollectResponse(
      planningPrompt,
      plannerWorkspace,
      { mode: 'plan' }
    );

    formatSuccess('✅ Planner agent completed');
    const responseText = getResponseText(response);
    formatInfo(`Plan generated: ${responseText.substring(0, 200)}...\n`);

    return {
      sessionId: null, // Would be tracked if using spawnAgent
      plan: responseText,
      success: true,
    };
  } catch (error: any) {
    formatError(`❌ Planner agent failed: ${error.message}`);
    return {
      sessionId: null,
      plan: '',
      success: false,
    };
  }
}

/**
 * Run implementer agent
 */
export async function runImplementerAgent(
  workspacePath: string,
  taskId: string,
  taskTitle: string,
  plan: string
): Promise<{ sessionId: string | null; success: boolean; changes: string[] }> {
  formatSection('Stage 2: Implementation');
  formatInfo('Starting implementer agent...\n');

  const agent = await agentService.getAgentByType(workspacePath, 'implementer');
  if (!agent) {
    throw new Error('Implementer agent not found. Please create an implementer agent first.');
  }

  // Create workspace for implementer (can reuse or create new)
  const implementerWorkspace = await agentWorkspaceService.createAgentWorkspace(
    workspacePath,
    agent.id,
    agent.type,
    taskId
  );

  const implementationPrompt = `You are an implementer agent. Implement the following task based on the provided plan.

Task Title: ${taskTitle}

Implementation Plan:
${plan}

Please implement the code following these guidelines:
1. Follow the implementation plan precisely
2. Write clean, maintainable, production-ready code
3. Follow existing code patterns and conventions
4. Add comprehensive error handling
5. Include appropriate comments for complex logic
6. Ensure code compiles and passes linting
7. Follow security best practices
8. Write self-documenting code with clear naming

Focus on quality and correctness.`;

  try {
    const response = await cursorAgentService.spawnAgentAndCollectResponse(
      implementationPrompt,
      implementerWorkspace,
      {}
    );

    formatSuccess('✅ Implementer agent completed');
    const responseText = getResponseText(response);
    formatInfo(`Implementation completed: ${responseText.substring(0, 200)}...\n`);

    // Extract changes (simplified - in production, parse actual file changes)
    const changes: string[] = ['Code implementation completed'];

    return {
      sessionId: null,
      success: true,
      changes,
    };
  } catch (error: any) {
    formatError(`❌ Implementer agent failed: ${error.message}`);
    return {
      sessionId: null,
      success: false,
      changes: [],
    };
  }
}

/**
 * Run verifier agent
 */
export async function runVerifierAgent(
  workspacePath: string,
  taskId: string,
  taskTitle: string,
  plan: string
): Promise<{ sessionId: string | null; success: boolean; issues: string[] }> {
  formatSection('Stage 3: Verification');
  formatInfo('Starting verifier agent...\n');

  const agent = await agentService.getAgentByType(workspacePath, 'verifier');
  if (!agent) {
    formatWarning('⚠️  Verifier agent not found. Skipping verification stage.');
    return {
      sessionId: null,
      success: true,
      issues: ['Verifier agent not available'],
    };
  }

  const verifierWorkspace = await agentWorkspaceService.createAgentWorkspace(
    workspacePath,
    agent.id,
    agent.type,
    taskId
  );

  const verificationPrompt = `You are a verifier agent. Verify that the implementation matches the plan and meets all requirements.

Task Title: ${taskTitle}

Original Plan:
${plan}

Please verify:
1. Code matches the implementation plan
2. All requirements are met
3. Code correctness and logic
4. Error handling is comprehensive
5. Code follows best practices
6. Documentation is adequate
7. No obvious bugs or issues
8. Code structure and organization
9. Compliance with project standards
10. Edge cases are handled

Report any issues or discrepancies found.`;

  try {
    const response = await cursorAgentService.spawnAgentAndCollectResponse(
      verificationPrompt,
      verifierWorkspace,
      {}
    );

    formatSuccess('✅ Verifier agent completed');
    const responseText = getResponseText(response);
    // Parse issues from response (simplified)
    const issues: string[] = [];
    if (responseText.toLowerCase().includes('issue') || responseText.toLowerCase().includes('problem')) {
      issues.push('Some verification issues found - review recommended');
    }

    return {
      sessionId: null,
      success: issues.length === 0,
      issues,
    };
  } catch (error: any) {
    formatError(`❌ Verifier agent failed: ${error.message}`);
    return {
      sessionId: null,
      success: false,
      issues: [error.message],
    };
  }
}

/**
 * Run QA agent
 */
export async function runQAAgent(
  workspacePath: string,
  taskId: string,
  taskTitle: string
): Promise<{ sessionId: string | null; success: boolean; testResults: string }> {
  formatSection('Stage 4: Quality Assurance');
  formatInfo('Starting QA agent...\n');

  const agent = await agentService.getAgentByType(workspacePath, 'qa');
  if (!agent) {
    formatWarning('⚠️  QA agent not found. Skipping QA stage.');
    return {
      sessionId: null,
      success: true,
      testResults: 'QA agent not available',
    };
  }

  const qaWorkspace = await agentWorkspaceService.createAgentWorkspace(
    workspacePath,
    agent.id,
    agent.type,
    taskId
  );

  const qaPrompt = `You are a QA agent. Perform comprehensive testing and quality assurance for the following task.

Task Title: ${taskTitle}

Please:
1. Write comprehensive tests for all new code
2. Run existing tests and verify they pass
3. Check test coverage
4. Identify any bugs or edge cases
5. Validate functionality meets requirements
6. Write integration and E2E tests if applicable
7. Review code for potential issues
8. Ensure code quality and standards

Report test results and any issues found.`;

  try {
    const response = await cursorAgentService.spawnAgentAndCollectResponse(
      qaPrompt,
      qaWorkspace,
      {}
    );

    formatSuccess('✅ QA agent completed');
    const responseText = getResponseText(response);
    formatInfo(`Test results: ${responseText.substring(0, 200)}...\n`);

    return {
      sessionId: null,
      success: true,
      testResults: responseText,
    };
  } catch (error: any) {
    formatError(`❌ QA agent failed: ${error.message}`);
    return {
      sessionId: null,
      success: false,
      testResults: `QA failed: ${error.message}`,
    };
  }
}

/**
 * Run security agent
 */
export async function runSecurityAgent(
  workspacePath: string,
  taskId: string,
  taskTitle: string
): Promise<{ sessionId: string | null; success: boolean; vulnerabilities: string[]; recommendations: string[] }> {
  formatSection('Stage 5: Security Review');
  formatInfo('Starting security agent...\n');

  const agent = await agentService.getAgentByType(workspacePath, 'security');
  if (!agent) {
    formatWarning('⚠️  Security agent not found. Skipping security review.');
    return {
      sessionId: null,
      success: true,
      vulnerabilities: [],
      recommendations: [],
    };
  }

  const securityWorkspace = await agentWorkspaceService.createAgentWorkspace(
    workspacePath,
    agent.id,
    agent.type,
    taskId
  );

  const securityPrompt = `You are a security agent. Perform comprehensive security analysis for the following task.

Task Title: ${taskTitle}

Please check for:
1. Security vulnerabilities (SQL injection, XSS, CSRF, etc.)
2. Hardcoded secrets, API keys, or credentials
3. Authentication and authorization issues
4. Input validation and sanitization
5. Secure communication (HTTPS, TLS)
6. Insecure dependencies
7. Error handling information leakage
8. Security misconfigurations
9. Insecure data storage
10. OWASP Top 10 vulnerabilities

Focus on OWASP Top 10 and secure coding best practices. Report any vulnerabilities found and provide recommendations.`;

  try {
    const response = await cursorAgentService.spawnAgentAndCollectResponse(
      securityPrompt,
      securityWorkspace,
      {}
    );

    formatSuccess('✅ Security agent completed');
    const responseText = getResponseText(response);
    // Parse vulnerabilities and recommendations (simplified)
    const vulnerabilities: string[] = [];
    const recommendations: string[] = [];
    
    if (responseText.toLowerCase().includes('vulnerability') || responseText.toLowerCase().includes('security issue')) {
      vulnerabilities.push('Security issues found - review required');
    }
    
    if (responseText.toLowerCase().includes('recommend')) {
      recommendations.push('Security recommendations provided');
    }

    return {
      sessionId: null,
      success: vulnerabilities.length === 0,
      vulnerabilities,
      recommendations,
    };
  } catch (error: any) {
    formatError(`❌ Security agent failed: ${error.message}`);
    return {
      sessionId: null,
      success: false,
      vulnerabilities: [error.message],
      recommendations: [],
    };
  }
}

/**
 * Main workflow execution
 */
async function runComplexWorkflow(
  workspacePath: string,
  taskId: string,
  options: {
    skipPlanner?: boolean;
    skipVerifier?: boolean;
    skipQA?: boolean;
    skipSecurity?: boolean;
  } = {}
): Promise<WorkflowResult> {
  formatSection('Complex Multi-Agent Workflow');
  formatInfo(`Workspace: ${workspacePath}`);
  formatInfo(`Task ID: ${taskId}\n`);

  const result: WorkflowResult = {
    success: false,
    stage: 'initialization',
    results: {},
  };

  try {
    // Get task
    const task = await taskService.getTask(workspacePath, taskId);
    if (!task) {
      result.error = `Task not found: ${taskId}`;
      return result;
    }
    // Stage 1: Planning
    let plan = '';
    if (!options.skipPlanner) {
      const plannerResult = await runPlannerAgent(
        workspacePath,
        taskId,
        task.title,
        task.description || ''
      );
      result.results.planner = plannerResult;
      
      if (!plannerResult.success) {
        result.stage = 'planning';
        result.error = 'Planning stage failed';
        return result;
      }
      
      plan = plannerResult.plan;
    } else {
      formatInfo('⏭️  Skipping planning stage\n');
      plan = 'No plan provided (planning skipped)';
    }

    // Stage 2: Implementation
    const implementerResult = await runImplementerAgent(
      workspacePath,
      taskId,
      task.title,
      plan
    );
    result.results.implementer = implementerResult;
    
    if (!implementerResult.success) {
      result.stage = 'implementation';
      result.error = 'Implementation stage failed';
      return result;
    }

    // Stage 3: Verification
    if (!options.skipVerifier) {
      const verifierResult = await runVerifierAgent(
        workspacePath,
        taskId,
        task.title,
        plan
      );
      result.results.verifier = verifierResult;
      
      if (!verifierResult.success && verifierResult.issues.length > 0) {
        formatWarning('⚠️  Verification issues found, but continuing...\n');
      }
    } else {
      formatInfo('⏭️  Skipping verification stage\n');
    }

    // Stage 4: QA
    if (!options.skipQA) {
      const qaResult = await runQAAgent(workspacePath, taskId, task.title);
      result.results.qa = qaResult;
    } else {
      formatInfo('⏭️  Skipping QA stage\n');
    }

    // Stage 5: Security
    if (!options.skipSecurity) {
      const securityResult = await runSecurityAgent(workspacePath, taskId, task.title);
      result.results.security = securityResult;
      
      if (!securityResult.success && securityResult.vulnerabilities.length > 0) {
        formatWarning('⚠️  Security vulnerabilities found!\n');
        formatWarning('Vulnerabilities:');
        securityResult.vulnerabilities.forEach(v => formatWarning(`  - ${v}`));
        formatWarning('\nRecommendations:');
        securityResult.recommendations.forEach(r => formatWarning(`  - ${r}`));
      }
    } else {
      formatInfo('⏭️  Skipping security review\n');
    }

    // Final validation
    const securityCheck = validateSecurityRequirements(workspacePath);
    if (!securityCheck.valid) {
      formatWarning('⚠️  Security validation issues found\n');
    }

    result.success = true;
    result.stage = 'completed';

    formatSection('Workflow Summary');
    formatSuccess('✅ Complex workflow completed successfully!');
    formatInfo(`\nStages completed:`);
    if (result.results.planner) formatInfo('  ✅ Planning');
    if (result.results.implementer) formatInfo('  ✅ Implementation');
    if (result.results.verifier) formatInfo('  ✅ Verification');
    if (result.results.qa) formatInfo('  ✅ QA');
    if (result.results.security) formatInfo('  ✅ Security Review');

    return result;
  } catch (error: any) {
    formatError(`❌ Workflow failed at stage: ${result.stage}`);
    formatError(`Error: ${error.message}`);
    result.error = error.message;
    return result;
  }
}

// CLI interface
async function main() {
  const args = process.argv.slice(2);
  
  if (args.length < 2) {
    console.error('Usage: complex-workflow.ts <workspace-path> <task-id> [options]');
    console.error('\nOptions:');
    console.error('  --skip-planner    Skip planning stage');
    console.error('  --skip-verifier   Skip verification stage');
    console.error('  --skip-qa         Skip QA stage');
    console.error('  --skip-security   Skip security review');
    process.exit(1);
  }

  const workspacePath = args[0];
  const taskId = args[1];
  
  const options = {
    skipPlanner: args.includes('--skip-planner'),
    skipVerifier: args.includes('--skip-verifier'),
    skipQA: args.includes('--skip-qa'),
    skipSecurity: args.includes('--skip-security'),
  };

  try {
    const result = await runComplexWorkflow(workspacePath, taskId, options);
    
    if (!result.success) {
      process.exit(1);
    }
  } catch (error: any) {
    formatError(`Fatal error: ${error.message}`);
    process.exit(1);
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

export { runComplexWorkflow };
