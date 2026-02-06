#!/usr/bin/env tsx
/**
 * Test Agent Workflow
 * Creates test tasks for different agents and tests the workflow
 */

import { taskService } from '../../src/services/task.service';
import { agentService } from '../../src/services/agent.service';
import { projectService } from '../../src/services/project.service';

const workspacePath = '/home/github/numrh-platform';

interface TestTask {
  title: string;
  description: string;
  filesToModify: string[];
  filesToRead: string[];
  expectedAgentType: string;
  priority: string;
}

const testTasks: TestTask[] = [
  {
    title: 'Implement REST API endpoint for user authentication',
    description: 'Create a new REST API endpoint for user authentication. Should handle login, logout, and token refresh. Include proper error handling and validation.',
    filesToModify: ['src/api/auth/route.ts', 'src/services/auth.service.ts'],
    filesToRead: ['src/types/user.ts', 'src/config/database.ts'],
    expectedAgentType: 'backend',
    priority: 'high',
  },
  {
    title: 'Create user login component with form validation',
    description: 'Build a React component for user login with email and password fields. Include form validation, error messages, and loading states.',
    filesToModify: ['src/components/auth/LoginForm.tsx', 'src/components/auth/LoginButton.tsx'],
    filesToRead: ['src/lib/validation.ts', 'src/hooks/useAuth.ts'],
    expectedAgentType: 'frontend',
    priority: 'high',
  },
  {
    title: 'Write unit tests for authentication service',
    description: 'Create comprehensive unit tests for the authentication service. Test all methods including login, logout, token validation, and error cases.',
    filesToModify: ['src/services/__tests__/auth.service.test.ts'],
    filesToRead: ['src/services/auth.service.ts'],
    expectedAgentType: 'qa',
    priority: 'medium',
  },
  {
    title: 'Setup CI/CD pipeline for automated testing',
    description: 'Configure GitHub Actions workflow for automated testing on pull requests. Include test execution, linting, and build verification.',
    filesToModify: ['.github/workflows/ci.yml', '.github/workflows/test.yml'],
    filesToRead: ['package.json', 'tsconfig.json'],
    expectedAgentType: 'devops',
    priority: 'medium',
  },
  {
    title: 'Add database migration for user preferences',
    description: 'Create a database migration to add user preferences table. Include fields for theme, language, and notification settings.',
    filesToModify: ['src/database/migrations/add_user_preferences.ts'],
    filesToRead: ['src/database/schema.ts'],
    expectedAgentType: 'backend',
    priority: 'low',
  },
  {
    title: 'Design and implement user dashboard UI',
    description: 'Create a modern user dashboard with widgets for statistics, recent activity, and quick actions. Use responsive design principles.',
    filesToModify: ['src/components/dashboard/Dashboard.tsx', 'src/components/dashboard/StatsWidget.tsx'],
    filesToRead: ['src/lib/ui-components.ts'],
    expectedAgentType: 'frontend',
    priority: 'high',
  },
  {
    title: 'Add integration tests for API endpoints',
    description: 'Write integration tests for all API endpoints. Test request/response flows, authentication, and error handling.',
    filesToModify: ['tests/integration/api.test.ts'],
    filesToRead: ['src/api/**/*.ts'],
    expectedAgentType: 'qa',
    priority: 'high',
  },
  {
    title: 'Configure Docker Compose for local development',
    description: 'Setup Docker Compose configuration for local development environment. Include database, Redis, and application services.',
    filesToModify: ['docker-compose.yml', 'docker-compose.dev.yml'],
    filesToRead: ['Dockerfile', '.env.example'],
    expectedAgentType: 'devops',
    priority: 'medium',
  },
  {
    title: 'Implement task coordination workflow',
    description: 'Create a workflow system to coordinate tasks between different agents. Handle task dependencies and agent assignments.',
    filesToModify: ['src/workflows/task-coordination.ts'],
    filesToRead: ['src/services/task.service.ts', 'src/services/agent.service.ts'],
    expectedAgentType: 'orchestrator',
    priority: 'high',
  },
  {
    title: 'Add E2E tests for user authentication flow',
    description: 'Create end-to-end tests for the complete user authentication flow. Test registration, login, password reset, and logout.',
    filesToModify: ['tests/e2e/auth.spec.ts'],
    filesToRead: ['src/components/auth/**/*.tsx', 'src/api/auth/**/*.ts'],
    expectedAgentType: 'qa',
    priority: 'medium',
  },
];

async function testAgentWorkflow() {
  console.log('🚀 Testing Agent Workflow\n');
  console.log('Creating test tasks for different agents...\n');

  // Get project
  const project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project) {
    console.error('❌ Project not found');
    process.exit(1);
  }

  console.log(`📁 Project: ${project.project.name}`);
  console.log(`🔗 Repository: ${project.project.githubRepo}\n`);

  // Get all agents
  const agents = await agentService.getAgents(workspacePath, false);
  console.log(`🤖 Available Agents: ${agents.length}`);
  agents.forEach((agent) => {
    console.log(`   - ${agent.name} (${agent.type}) - ${agent.enabled ? 'Enabled' : 'Disabled'}`);
  });
  console.log('');

  const results: Array<{
    task: any;
    matchedAgent: any;
    matchScore: number;
    matchReason: string;
  }> = [];

  // Create tasks and test agent matching
  for (const testTask of testTasks) {
    console.log(`📝 Creating task: ${testTask.title}`);
    
    // Create task
    const task = await taskService.createTask(workspacePath, {
      projectId: project.project.id,
      title: testTask.title,
      description: testTask.description,
      state: 'BACKLOG',
      priority: testTask.priority,
      filesToModify: testTask.filesToModify,
      filesToRead: testTask.filesToRead,
    });

    console.log(`   ✅ Task created: ${task.id}`);

    // Match agent
    const matchResult = await agentService.matchAgentToTask(workspacePath, task);
    
    if (matchResult.agent) {
      console.log(`   🤖 Matched to: ${matchResult.agent.name} (${matchResult.agent.type})`);
      console.log(`   📊 Match score: ${matchResult.score}`);
      console.log(`   💡 Reason: ${matchResult.reason}`);
      
      // Assign task to agent
      await taskService.assignTask(workspacePath, task.id, matchResult.agent.id);
      console.log(`   ✅ Task assigned to agent`);
      
      // Verify expected agent type
      if (matchResult.agent.type === testTask.expectedAgentType) {
        console.log(`   ✅ Expected agent type matches!`);
      } else {
        console.log(`   ⚠️  Expected ${testTask.expectedAgentType}, got ${matchResult.agent.type}`);
      }
      
      results.push({
        task,
        matchedAgent: matchResult.agent,
        matchScore: matchResult.score,
        matchReason: matchResult.reason,
      });
    } else {
      console.log(`   ❌ No agent matched`);
      results.push({
        task,
        matchedAgent: null,
        matchScore: 0,
        matchReason: matchResult.reason,
      });
    }
    
    console.log('');
  }

  // Summary
  console.log('📊 Summary\n');
  console.log(`Total tasks created: ${results.length}`);
  console.log(`Tasks matched to agents: ${results.filter(r => r.matchedAgent).length}`);
  console.log(`Tasks without matches: ${results.filter(r => !r.matchedAgent).length}`);
  
  console.log('\n🤖 Agent Assignment Summary:');
  const agentCounts: Record<string, number> = {};
  results.forEach(r => {
    if (r.matchedAgent) {
      agentCounts[r.matchedAgent.type] = (agentCounts[r.matchedAgent.type] || 0) + 1;
    }
  });
  
  Object.entries(agentCounts).forEach(([type, count]) => {
    console.log(`   ${type}: ${count} tasks`);
  });

  console.log('\n✅ Agent workflow test completed!');
  console.log('\n📋 View tasks with:');
  console.log('   npm run cli task list -- --workspace /home/github/numrh-platform');
}

testAgentWorkflow().catch((error) => {
  console.error('❌ Test failed:', error);
  process.exit(1);
});
