#!/usr/bin/env tsx
/**
 * Numrh Platform Development Tasks
 * Creates real tasks for agents to work on features and bugs
 */

import { taskService } from '../../src/services/task.service';
import { agentService } from '../../src/services/agent.service';
import { projectService } from '../../src/services/project.service';

const workspacePath = '/home/github/numrh-platform';

interface DevelopmentTask {
  title: string;
  description: string;
  filesToModify: string[];
  filesToRead: string[];
  expectedAgentType: string;
  priority: 'high' | 'medium' | 'low';
  category: 'feature' | 'bug' | 'improvement';
}

const developmentTasks: DevelopmentTask[] = [
  // ===== FEATURES =====
  {
    title: 'Add payment provider configuration API endpoint',
    description: 'Create REST API endpoint for managing payment provider configurations. Should support CRUD operations for payment providers (Stripe, PayPal, Mada). Include validation, error handling, and proper authentication.',
    filesToModify: [
      'services/platform-api/src/controllers/payment-provider-config.controller.ts',
      'services/platform-api/src/routes/payment.routes.ts',
      'services/platform-api/src/services/payment-provider-config.service.ts'
    ],
    filesToRead: [
      'services/platform-api/src/services/payments/README.md',
      'services/platform-api/src/services/payments/types.ts',
      'services/platform-api/src/middleware/auth.ts'
    ],
    expectedAgentType: 'backend',
    priority: 'high',
    category: 'feature',
  },
  {
    title: 'Implement payment provider selection UI in dashboard',
    description: 'Create React component for selecting and configuring payment providers in the platform dashboard. Include form validation, provider cards, and status indicators.',
    filesToModify: [
      'services/platform-dashboard/src/app/admin/payments/providers/page.tsx',
      'services/platform-dashboard/src/components/payments/ProviderCard.tsx',
      'services/platform-dashboard/src/components/payments/ProviderForm.tsx'
    ],
    filesToRead: [
      'services/platform-dashboard/src/components/chat/ChatUI.tsx',
      'services/platform-dashboard/package.json'
    ],
    expectedAgentType: 'frontend',
    priority: 'high',
    category: 'feature',
  },
  {
    title: 'Add unit tests for payment service',
    description: 'Write comprehensive unit tests for the payment service. Test all payment operations including intent creation, subscription management, refunds, and error handling.',
    filesToModify: [
      'services/platform-api/src/__tests__/services/payment.service.test.ts',
      'services/platform-api/src/__tests__/services/payment-provider.test.ts'
    ],
    filesToRead: [
      'services/platform-api/src/services/payments/payment.service.ts',
      'services/platform-api/src/services/payments/providers/stripe.provider.ts'
    ],
    expectedAgentType: 'qa',
    priority: 'high',
    category: 'feature',
  },
  {
    title: 'Setup CI/CD pipeline for automated testing',
    description: 'Configure GitHub Actions workflow for automated testing on all services. Include test execution, linting, type checking, and build verification for each service.',
    filesToModify: [
      '.github/workflows/ci.yml',
      '.github/workflows/test.yml',
      '.github/workflows/build.yml'
    ],
    filesToRead: [
      'package.json',
      'services/platform-api/package.json',
      'services/customer-portal/package.json'
    ],
    expectedAgentType: 'devops',
    priority: 'high',
    category: 'feature',
  },
  {
    title: 'Add database migration for payment provider settings',
    description: 'Create Prisma migration to add payment_provider_settings table. Include fields for provider type, configuration JSON, enabled status, and tenant association.',
    filesToModify: [
      'services/platform-api/prisma/migrations/add_payment_provider_settings/migration.sql',
      'services/platform-api/prisma/schema.prisma'
    ],
    filesToRead: [
      'services/platform-api/prisma/schema.prisma',
      'services/platform-api/src/repositories/tenant.repository.ts'
    ],
    expectedAgentType: 'backend',
    priority: 'high',
    category: 'feature',
  },
  {
    title: 'Create payment provider selection component for customer portal',
    description: 'Build React component for customers to select payment method during checkout. Support multiple providers, show provider logos, and handle selection state.',
    filesToModify: [
      'services/customer-portal/src/components/checkout/PaymentProviderSelector.tsx',
      'services/customer-portal/src/components/checkout/PaymentMethodCard.tsx'
    ],
    filesToRead: [
      'services/customer-portal/src/stores/authStore.ts',
      'services/customer-portal/package.json'
    ],
    expectedAgentType: 'frontend',
    priority: 'medium',
    category: 'feature',
  },
  {
    title: 'Add integration tests for payment flow',
    description: 'Write integration tests for complete payment flow from intent creation to webhook processing. Test Stripe integration, error scenarios, and edge cases.',
    filesToModify: [
      'services/platform-api/src/__tests__/integration/payment-flow.test.ts',
      'services/platform-api/src/__tests__/integration/payment-webhook.test.ts'
    ],
    filesToRead: [
      'services/platform-api/src/__tests__/integration/setup.test-env.ts',
      'services/platform-api/src/services/payments/payment.service.ts'
    ],
    expectedAgentType: 'qa',
    priority: 'high',
    category: 'feature',
  },
  {
    title: 'Configure Docker Compose for payment service testing',
    description: 'Setup Docker Compose configuration for local payment service testing. Include Stripe test mode, webhook testing, and database setup.',
    filesToModify: [
      'docker/compose/test.yml',
      'docker/compose/local.yml'
    ],
    filesToRead: [
      'docker/compose/base.yml',
      'services/platform-api/.env.example'
    ],
    expectedAgentType: 'devops',
    priority: 'medium',
    category: 'feature',
  },
  {
    title: 'Implement payment webhook handler',
    description: 'Create webhook handler for payment provider events. Handle payment success, failure, subscription updates, and refund events. Include proper validation and idempotency.',
    filesToModify: [
      'services/platform-api/src/controllers/payment-webhook.controller.ts',
      'services/platform-api/src/services/payments/webhook-handler.service.ts',
      'services/platform-api/src/routes/payment.routes.ts'
    ],
    filesToRead: [
      'services/platform-api/src/services/webhook.service.ts',
      'services/platform-api/src/middleware/auth.ts'
    ],
    expectedAgentType: 'backend',
    priority: 'high',
    category: 'feature',
  },
  {
    title: 'Add payment analytics dashboard',
    description: 'Create analytics dashboard component showing payment metrics, revenue charts, transaction history, and provider performance. Use charts library for visualization.',
    filesToModify: [
      'services/platform-dashboard/src/app/admin/analytics/payments/page.tsx',
      'services/platform-dashboard/src/components/analytics/PaymentMetrics.tsx',
      'services/platform-dashboard/src/components/analytics/RevenueChart.tsx'
    ],
    filesToRead: [
      'services/platform-dashboard/src/app/admin/analytics/analytics-template.tsx',
      'services/platform-api/src/controllers/analytics.controller.ts'
    ],
    expectedAgentType: 'frontend',
    priority: 'medium',
    category: 'feature',
  },
  
  // ===== BUGS =====
  {
    title: 'Fix console.error statements in production code',
    description: 'Replace all console.error statements with proper logging using winston logger. Found in platform-dashboard AI components. Ensure proper log levels and error context.',
    filesToModify: [
      'services/platform-dashboard/src/app/admin/ai/components/SecretsSection.tsx',
      'services/platform-dashboard/src/app/admin/ai/components/ProductImageGenerationForm.tsx',
      'services/platform-dashboard/src/app/admin/ai/components/MarketingGenerationForm.tsx',
      'services/platform-dashboard/src/app/admin/ai/components/ProductExtractionForm.tsx',
      'services/platform-dashboard/src/app/admin/ai/components/JobStatusCard.tsx',
      'services/platform-dashboard/src/app/admin/ai/components/AgentConfigsSection.tsx',
      'services/platform-dashboard/src/app/admin/ai/components/FeatureFlagsSection.tsx',
      'services/platform-dashboard/src/app/admin/ai/components/LogoGenerationForm.tsx',
      'services/platform-dashboard/src/app/admin/ai/components/AssistantChatForm.tsx',
      'services/platform-dashboard/src/components/chat/ChatUI.tsx'
    ],
    filesToRead: [
      'services/platform-dashboard/src/utils/logger.ts',
      'services/platform-api/src/utils/logger.ts'
    ],
    expectedAgentType: 'backend',
    priority: 'medium',
    category: 'bug',
  },
  {
    title: 'Fix missing error handling in auth store',
    description: 'Add proper error handling and user feedback for failed tenant fetch operations in auth store. Currently only logs to console without user notification.',
    filesToModify: [
      'services/customer-portal/src/stores/authStore.ts',
      'services/customer-portal/src/app/[locale]/(dashboard)/layout.tsx'
    ],
    filesToRead: [
      'services/customer-portal/src/stores/authStore.ts',
      'services/customer-portal/src/lib/utils/error-handling.ts'
    ],
    expectedAgentType: 'frontend',
    priority: 'high',
    category: 'bug',
  },
  {
    title: 'Fix hardcoded Stripe keys in config',
    description: 'Remove hardcoded Stripe test keys from config file. Ensure all keys come from environment variables with proper validation and error messages if missing.',
    filesToModify: [
      'services/platform-api/src/config/index.ts'
    ],
    filesToRead: [
      'services/platform-api/src/config/index.ts',
      'services/platform-api/.env.example'
    ],
    expectedAgentType: 'backend',
    priority: 'high',
    category: 'bug',
  },
  {
    title: 'Add missing encryption key validation',
    description: 'Fix encryption key warning to throw error in production instead of just warning. Add proper validation on application startup.',
    filesToModify: [
      'services/platform-api/src/config/index.ts',
      'services/platform-api/src/services/encryption.service.ts'
    ],
    filesToRead: [
      'services/platform-api/src/config/index.ts',
      'services/platform-api/src/utils/encryption.ts'
    ],
    expectedAgentType: 'backend',
    priority: 'high',
    category: 'bug',
  },
  {
    title: 'Fix missing error boundaries in dashboard',
    description: 'Add React error boundaries to dashboard components to prevent full app crashes. Handle errors gracefully with user-friendly messages.',
    filesToModify: [
      'services/platform-dashboard/src/components/ErrorBoundary.tsx',
      'services/platform-dashboard/src/app/layout.tsx'
    ],
    filesToRead: [
      'services/platform-dashboard/src/app/layout.tsx',
      'services/customer-portal/src/app/[locale]/(dashboard)/layout.tsx'
    ],
    expectedAgentType: 'frontend',
    priority: 'medium',
    category: 'bug',
  },
  {
    title: 'Add input validation for payment amounts',
    description: 'Add validation for payment amounts to prevent negative values, zero amounts, and invalid currency codes. Include proper error messages.',
    filesToModify: [
      'services/platform-api/src/services/payments/payment.service.ts',
      'services/platform-api/src/controllers/payment-provider-config.controller.ts'
    ],
    filesToRead: [
      'services/platform-api/src/services/payments/types.ts',
      'services/platform-api/src/utils/api-response.ts'
    ],
    expectedAgentType: 'backend',
    priority: 'high',
    category: 'bug',
  },
  {
    title: 'Fix race condition in tenant service CLI',
    description: 'Fix potential race condition in tenant service publish command. Add proper error handling and validation for required arguments.',
    filesToModify: [
      'services/tenant-service/src/cli/publish-medusa-command.ts'
    ],
    filesToRead: [
      'services/tenant-service/src/cli/publish-medusa-command.ts',
      'services/tenant-service/package.json'
    ],
    expectedAgentType: 'backend',
    priority: 'medium',
    category: 'bug',
  },
  {
    title: 'Add missing type definitions for payment providers',
    description: 'Add complete TypeScript type definitions for all payment provider interfaces. Ensure type safety for provider configuration and responses.',
    filesToModify: [
      'services/platform-api/src/services/payments/types.ts',
      'services/platform-api/src/services/payments/base.provider.ts'
    ],
    filesToRead: [
      'services/platform-api/src/services/payments/types.ts',
      'services/platform-api/src/services/payments/providers/stripe.provider.ts'
    ],
    expectedAgentType: 'backend',
    priority: 'medium',
    category: 'bug',
  },
  {
    title: 'Fix missing error handling in payment webhook',
    description: 'Add comprehensive error handling for payment webhook processing. Include retry logic, idempotency checks, and proper logging.',
    filesToModify: [
      'services/platform-api/src/services/payments/webhook-handler.service.ts',
      'services/platform-api/src/controllers/payment-webhook.controller.ts'
    ],
    filesToRead: [
      'services/platform-api/src/services/webhook.service.ts',
      'services/platform-api/src/middleware/errorHandler.ts'
    ],
    expectedAgentType: 'backend',
    priority: 'high',
    category: 'bug',
  },
  {
    title: 'Add missing tests for payment provider registry',
    description: 'Write unit tests for payment provider registry to ensure proper provider registration, retrieval, and error handling.',
    filesToModify: [
      'services/platform-api/src/__tests__/services/payment-registry.test.ts'
    ],
    filesToRead: [
      'services/platform-api/src/services/payments/providers/index.ts',
      'services/platform-api/src/services/payments/payment.service.ts'
    ],
    expectedAgentType: 'qa',
    priority: 'medium',
    category: 'bug',
  },
];

async function createNumrhPlatformTasks() {
  console.log('🚀 Creating Numrh Platform Development Tasks\n');
  console.log('This will create tasks for features and bugs to be worked on by agents.\n');

  // Get project
  const project = await projectService.getProjectByWorkspace(workspacePath);
  if (!project) {
    console.error('❌ Project not found. Please initialize the project first.');
    process.exit(1);
  }

  console.log(`📁 Project: ${project.project.name}`);
  console.log(`🔗 Repository: ${project.project.githubRepo}\n`);

  // Get all agents
  const agents = await agentService.getAgents(workspacePath, false);
  console.log(`🤖 Available Agents: ${agents.length}\n`);

  const results: Array<{
    task: any;
    matchedAgent: any;
    matchScore: number;
    category: string;
  }> = [];

  // Separate features and bugs
  const features = developmentTasks.filter(t => t.category === 'feature');
  const bugs = developmentTasks.filter(t => t.category === 'bug');

  console.log(`📋 Creating ${features.length} feature tasks and ${bugs.length} bug tasks...\n`);

  // Create tasks
  for (const devTask of developmentTasks) {
    const categoryEmoji = devTask.category === 'feature' ? '✨' : '🐛';
    console.log(`${categoryEmoji} Creating ${devTask.category}: ${devTask.title}`);
    
    // Create task
    const task = await taskService.createTask(workspacePath, {
      projectId: project.project.id,
      title: devTask.title,
      description: devTask.description,
      state: 'BACKLOG',
      priority: devTask.priority.toUpperCase(),
      filesToModify: devTask.filesToModify,
      filesToRead: devTask.filesToRead,
    });

    console.log(`   ✅ Task created: ${task.id.substring(0, 20)}...`);

    // Match agent
    const matchResult = await agentService.matchAgentToTask(workspacePath, task);
    
    if (matchResult.agent) {
      console.log(`   🤖 Matched to: ${matchResult.agent.name} (${matchResult.agent.type})`);
      console.log(`   📊 Score: ${matchResult.score}`);
      
      // Assign task to agent
      await taskService.assignTask(workspacePath, task.id, matchResult.agent.id);
      console.log(`   ✅ Assigned to agent`);
      
      // Check if match is correct
      if (matchResult.agent.type === devTask.expectedAgentType) {
        console.log(`   ✅ Expected agent type matches!`);
      } else {
        console.log(`   ⚠️  Expected ${devTask.expectedAgentType}, got ${matchResult.agent.type}`);
      }
      
      results.push({
        task,
        matchedAgent: matchResult.agent,
        matchScore: matchResult.score,
        category: devTask.category,
      });
    } else {
      console.log(`   ❌ No agent matched`);
      results.push({
        task,
        matchedAgent: null,
        matchScore: 0,
        category: devTask.category,
      });
    }
    
    console.log('');
  }

  // Summary
  console.log('📊 Summary\n');
  console.log(`Total tasks created: ${results.length}`);
  console.log(`Features: ${features.length}`);
  console.log(`Bugs: ${bugs.length}`);
  console.log(`Tasks matched to agents: ${results.filter(r => r.matchedAgent).length}`);
  console.log(`Tasks without matches: ${results.filter(r => !r.matchedAgent).length}`);
  
  console.log('\n🤖 Agent Assignment Summary:');
  const agentCounts: Record<string, { total: number; features: number; bugs: number }> = {};
  results.forEach(r => {
    if (r.matchedAgent) {
      const type = r.matchedAgent.type;
      if (!agentCounts[type]) {
        agentCounts[type] = { total: 0, features: 0, bugs: 0 };
      }
      agentCounts[type].total++;
      if (r.category === 'feature') {
        agentCounts[type].features++;
      } else {
        agentCounts[type].bugs++;
      }
    }
  });
  
  Object.entries(agentCounts).forEach(([type, counts]) => {
    console.log(`   ${type}: ${counts.total} tasks (${counts.features} features, ${counts.bugs} bugs)`);
  });

  console.log('\n✅ Numrh Platform tasks created successfully!');
  console.log('\n📋 View tasks with:');
  console.log('   npm run cli task list -- --workspace /home/github/numrh-platform');
  console.log('\n🔍 Filter by priority:');
  console.log('   npm run cli task list -- --workspace /home/github/numrh-platform --state backlog');
}

createNumrhPlatformTasks().catch((error) => {
  console.error('❌ Failed:', error);
  process.exit(1);
});
