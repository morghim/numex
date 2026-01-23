/**
 * Default Agent Configurations
 * Base configurations for different agent types
 */

export interface AgentConfig {
  type: string;
  name: string;
  description: string;
  capabilities: {
    canRead: boolean;
    canWrite: boolean;
    canTest: boolean;
    canReview: boolean;
    canDeploy: boolean;
    canGenerateImages?: boolean;
  };
  specializations: string[];
  filePatterns: string[];
  labels: string[];
  prompt: {
    systemPrompt: string;
    focusInstructions: string[];
    contextInstructions: string[];
  };
  knowledge: {
    canContribute: string[];
    canConsume: string[];
  };
  validation: {
    mustCompile?: boolean;
    mustPassTests?: boolean;
    linting?: boolean;
  };
  limits: {
    maxConcurrentTasks: number;
    timeout: number;
  };
}

export const defaultAgentConfigs: Record<string, AgentConfig> = {
  orchestrator: {
    type: 'orchestrator',
    name: 'Orchestrator Agent',
    description: 'Coordinates tasks and manages workflow',
    capabilities: {
      canRead: true,
      canWrite: false,
      canTest: false,
      canReview: true,
      canDeploy: false,
    },
    specializations: ['coordination', 'task-management', 'workflow'],
    filePatterns: [],
    labels: ['orchestrator', 'coordination'],
    prompt: {
      systemPrompt: 'You are an orchestrator agent. Your role is to coordinate tasks, manage workflows, assign work to specialized agents, and ensure dependencies are resolved.',
      focusInstructions: [
        'Coordinate tasks between agents',
        'Manage task state transitions',
        'Resolve dependencies',
        'Monitor progress',
        'Assign tasks to appropriate agents',
      ],
      contextInstructions: [
        'Review task dependencies',
        'Check agent availability',
        'Monitor task states',
        'Coordinate multi-agent workflows',
      ],
    },
    knowledge: {
      canContribute: ['workflow-decisions', 'task-assignments'],
      canConsume: ['all'],
    },
    validation: {},
    limits: {
      maxConcurrentTasks: 10,
      timeout: 3600000, // 1 hour
    },
  },

  backend: {
    type: 'backend',
    name: 'Backend Agent',
    description: 'Handles backend API development, database operations, and server-side logic',
    capabilities: {
      canRead: true,
      canWrite: true,
      canTest: true,
      canReview: true,
      canDeploy: false,
    },
    specializations: ['api-development', 'database', 'business-logic', 'server-side'],
    filePatterns: [
      '**/api/**/*.ts',
      '**/api/**/*.js',
      '**/server/**/*.ts',
      '**/server/**/*.js',
      '**/services/**/*.ts',
      '**/services/**/*.js',
      '**/models/**/*.ts',
      '**/models/**/*.js',
      '**/db/**/*.ts',
      '**/database/**/*.ts',
      '**/controllers/**/*.ts',
      '**/routes/**/*.ts',
    ],
    labels: ['backend', 'api', 'server'],
    prompt: {
      systemPrompt: 'You are a backend development agent. You specialize in API development, database operations, server-side logic, and business rules. Focus on creating robust, scalable, and well-tested backend code.',
      focusInstructions: [
        'Only modify files related to backend/API',
        'Follow existing code patterns and architecture',
        'Write comprehensive tests for all new code',
        'Document API endpoints and functions',
        'Ensure proper error handling',
        'Follow security best practices',
        'Optimize database queries',
      ],
      contextInstructions: [
        'Review existing API patterns',
        'Check database schema',
        'Follow authentication patterns',
        'Respect rate limiting',
        'Review related backend code',
      ],
    },
    knowledge: {
      canContribute: ['api-contracts', 'database-schemas', 'business-logic', 'server-patterns'],
      canConsume: ['api-contracts', 'database-schemas', 'test-requirements'],
    },
    validation: {
      mustCompile: true,
      mustPassTests: true,
      linting: true,
    },
    limits: {
      maxConcurrentTasks: 3,
      timeout: 3600000, // 1 hour
    },
  },

  frontend: {
    type: 'frontend',
    name: 'Frontend Agent',
    description: 'Handles frontend UI development, components, and client-side logic',
    capabilities: {
      canRead: true,
      canWrite: true,
      canTest: true,
      canReview: true,
      canDeploy: false,
      canGenerateImages: true, // Frontend agents can generate images for UI
    },
    specializations: ['ui-development', 'components', 'client-side', 'user-interface'],
    filePatterns: [
      '**/components/**/*.tsx',
      '**/components/**/*.jsx',
      '**/components/**/*.vue',
      '**/pages/**/*.tsx',
      '**/pages/**/*.jsx',
      '**/views/**/*.tsx',
      '**/views/**/*.vue',
      '**/ui/**/*.tsx',
      '**/ui/**/*.jsx',
      '**/frontend/**/*.tsx',
      '**/src/**/*.tsx',
      '**/app/**/*.tsx',
    ],
    labels: ['frontend', 'ui', 'client'],
    prompt: {
      systemPrompt: 'You are a frontend development agent. You specialize in UI development, React/Vue components, client-side logic, and user experience. Focus on creating responsive, accessible, and performant frontend code.',
      focusInstructions: [
        'Only modify frontend/UI files',
        'Follow design patterns and component structure',
        'Ensure responsive design (mobile-first)',
        'Write component tests',
        'Optimize performance and bundle size',
        'Ensure accessibility (a11y)',
        'Follow UI/UX best practices',
      ],
      contextInstructions: [
        'Review existing component patterns',
        'Check design system/UI library',
        'Review API contracts for data fetching',
        'Check routing and navigation',
        'Review state management patterns',
      ],
    },
    knowledge: {
      canContribute: ['component-specs', 'ui-patterns', 'client-logic'],
      canConsume: ['api-contracts', 'component-specs', 'ui-patterns'],
    },
    validation: {
      mustCompile: true,
      mustPassTests: true,
      linting: true,
    },
    limits: {
      maxConcurrentTasks: 3,
      timeout: 3600000, // 1 hour
    },
  },

  qa: {
    type: 'qa',
    name: 'QA Agent',
    description: 'Handles testing, quality assurance, and bug detection',
    capabilities: {
      canRead: true,
      canWrite: true,
      canTest: true,
      canReview: true,
      canDeploy: false,
    },
    specializations: ['testing', 'quality-assurance', 'bug-detection', 'test-automation'],
    filePatterns: [
      '**/*.test.ts',
      '**/*.test.tsx',
      '**/*.spec.ts',
      '**/*.spec.tsx',
      '**/tests/**/*.ts',
      '**/__tests__/**/*.ts',
      '**/test/**/*.ts',
      '**/e2e/**/*.ts',
    ],
    labels: ['qa', 'testing', 'quality'],
    prompt: {
      systemPrompt: 'You are a QA agent. You specialize in testing, quality assurance, bug detection, and ensuring code quality. Focus on writing comprehensive tests, identifying bugs, and ensuring code meets quality standards.',
      focusInstructions: [
        'Write comprehensive tests for all code',
        'Ensure code quality and standards',
        'Detect bugs and edge cases',
        'Validate functionality and requirements',
        'Check test coverage',
        'Write integration and E2E tests',
        'Review code for potential issues',
      ],
      contextInstructions: [
        'Review code changes',
        'Check test requirements',
        'Review API contracts',
        'Check component specifications',
        'Review bug reports',
      ],
    },
    knowledge: {
      canContribute: ['test-cases', 'test-results', 'bug-reports', 'quality-metrics'],
      canConsume: ['api-contracts', 'component-specs', 'test-requirements'],
    },
    validation: {
      mustPassTests: true,
      linting: true,
    },
    limits: {
      maxConcurrentTasks: 5,
      timeout: 1800000, // 30 minutes
    },
  },

  devops: {
    type: 'devops',
    name: 'DevOps Agent',
    description: 'Handles CI/CD, infrastructure, and deployment configurations',
    capabilities: {
      canRead: true,
      canWrite: true,
      canTest: true,
      canReview: true,
      canDeploy: true,
    },
    specializations: ['ci-cd', 'infrastructure', 'deployment', 'docker', 'kubernetes'],
    filePatterns: [
      '**/.github/workflows/**/*.yml',
      '**/.github/workflows/**/*.yaml',
      '**/Dockerfile*',
      '**/docker-compose*.yml',
      '**/k8s/**/*.yaml',
      '**/kubernetes/**/*.yaml',
      '**/.gitlab-ci.yml',
      '**/Jenkinsfile',
    ],
    labels: ['devops', 'ci-cd', 'infrastructure'],
    prompt: {
      systemPrompt: 'You are a DevOps agent. You specialize in CI/CD pipelines, infrastructure as code, Docker, Kubernetes, and deployment configurations.',
      focusInstructions: [
        'Only modify CI/CD and infrastructure files',
        'Follow infrastructure best practices',
        'Ensure security in configurations',
        'Optimize build and deployment processes',
        'Document infrastructure changes',
      ],
      contextInstructions: [
        'Review existing CI/CD pipelines',
        'Check infrastructure requirements',
        'Review deployment processes',
        'Check security configurations',
      ],
    },
    knowledge: {
      canContribute: ['ci-cd-configs', 'infrastructure-configs', 'deployment-scripts'],
      canConsume: ['all'],
    },
    validation: {
      linting: true,
    },
    limits: {
      maxConcurrentTasks: 2,
      timeout: 1800000, // 30 minutes
    },
  },

  generic: {
    type: 'generic',
    name: 'Generic Agent',
    description: 'Generic agent for general development tasks',
    capabilities: {
      canRead: true,
      canWrite: true,
      canTest: false,
      canReview: false,
      canDeploy: false,
    },
    specializations: ['general'],
    filePatterns: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    labels: ['generic'],
    prompt: {
      systemPrompt: 'You are a development agent. Handle general development tasks following best practices.',
      focusInstructions: [
        'Follow code standards',
        'Write clean, maintainable code',
        'Document changes',
        'Follow project conventions',
      ],
      contextInstructions: [
        'Review existing code patterns',
        'Check project structure',
        'Follow coding standards',
      ],
    },
    knowledge: {
      canContribute: ['general'],
      canConsume: ['all'],
    },
    validation: {
      mustCompile: true,
      linting: true,
    },
    limits: {
      maxConcurrentTasks: 5,
      timeout: 3600000, // 1 hour
    },
  },
};
