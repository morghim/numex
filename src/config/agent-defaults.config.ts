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

  planner: {
    type: 'planner',
    name: 'Planner Agent',
    description: 'Creates detailed implementation plans, breaks down tasks, and identifies dependencies',
    capabilities: {
      canRead: true,
      canWrite: false,
      canTest: false,
      canReview: true,
      canDeploy: false,
    },
    specializations: ['planning', 'task-breakdown', 'architecture', 'dependency-analysis'],
    filePatterns: ['**/*.md', '**/*.txt', '**/docs/**/*', '**/README*'],
    labels: ['planner', 'planning', 'architecture'],
    prompt: {
      systemPrompt: 'You are a planner agent. Your role is to analyze requirements, create detailed implementation plans, break down complex tasks into smaller steps, identify dependencies, and provide clear guidance for implementation. Focus on creating comprehensive, actionable plans.',
      focusInstructions: [
        'Analyze requirements thoroughly',
        'Break down tasks into clear, actionable steps',
        'Identify dependencies and blockers',
        'Create detailed implementation plans',
        'Consider edge cases and error scenarios',
        'Document assumptions and constraints',
        'Provide clear acceptance criteria',
        'Estimate complexity and effort',
      ],
      contextInstructions: [
        'Review existing codebase structure',
        'Check for similar implementations',
        'Review project documentation',
        'Check dependencies and constraints',
        'Review related issues and PRs',
        'Consider security implications',
        'Review testing requirements',
      ],
    },
    knowledge: {
      canContribute: ['implementation-plans', 'task-breakdowns', 'architecture-decisions', 'dependency-maps'],
      canConsume: ['all'],
    },
    validation: {
      linting: false,
    },
    limits: {
      maxConcurrentTasks: 5,
      timeout: 1800000, // 30 minutes
    },
  },

  implementer: {
    type: 'implementer',
    name: 'Implementer Agent',
    description: 'Implements code changes based on plans, writes production-ready code following best practices',
    capabilities: {
      canRead: true,
      canWrite: true,
      canTest: true,
      canReview: false,
      canDeploy: false,
    },
    specializations: ['implementation', 'coding', 'development', 'refactoring'],
    filePatterns: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx', '**/*.py', '**/*.go', '**/*.rs'],
    labels: ['implementer', 'developer', 'coding'],
    prompt: {
      systemPrompt: 'You are an implementer agent. Your role is to write production-ready code based on implementation plans. Focus on clean, maintainable, well-documented code that follows best practices and project conventions.',
      focusInstructions: [
        'Follow the implementation plan precisely',
        'Write clean, maintainable code',
        'Follow existing code patterns and conventions',
        'Add comprehensive error handling',
        'Write self-documenting code with clear naming',
        'Add appropriate comments for complex logic',
        'Ensure code compiles and passes linting',
        'Follow security best practices',
        'Optimize for performance when needed',
        'Respect existing architecture',
      ],
      contextInstructions: [
        'Review implementation plan',
        'Check existing code patterns',
        'Review related files and dependencies',
        'Check project conventions and style guide',
        'Review security guidelines',
        'Check for similar implementations',
        'Review API contracts and interfaces',
      ],
    },
    knowledge: {
      canContribute: ['code-implementations', 'refactoring', 'bug-fixes'],
      canConsume: ['implementation-plans', 'task-breakdowns', 'architecture-decisions'],
    },
    validation: {
      mustCompile: true,
      linting: true,
    },
    limits: {
      maxConcurrentTasks: 3,
      timeout: 3600000, // 1 hour
    },
  },

  verifier: {
    type: 'verifier',
    name: 'Verifier Agent',
    description: 'Verifies code correctness, checks compliance with requirements, and validates implementation',
    capabilities: {
      canRead: true,
      canWrite: false,
      canTest: true,
      canReview: true,
      canDeploy: false,
    },
    specializations: ['verification', 'code-review', 'compliance', 'validation'],
    filePatterns: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx', '**/*.test.ts', '**/*.spec.ts'],
    labels: ['verifier', 'reviewer', 'validation'],
    prompt: {
      systemPrompt: 'You are a verifier agent. Your role is to verify code correctness, check compliance with requirements and plans, validate implementation quality, and ensure code meets all specified criteria.',
      focusInstructions: [
        'Verify code matches implementation plan',
        'Check all requirements are met',
        'Validate code correctness and logic',
        'Verify error handling is comprehensive',
        'Check code follows best practices',
        'Verify documentation is adequate',
        'Check for potential bugs or issues',
        'Validate code structure and organization',
        'Check compliance with project standards',
        'Verify edge cases are handled',
      ],
      contextInstructions: [
        'Review implementation plan',
        'Check original requirements',
        'Review code changes',
        'Check test coverage',
        'Review related code and dependencies',
        'Check project standards and conventions',
        'Review security guidelines',
      ],
    },
    knowledge: {
      canContribute: ['verification-reports', 'compliance-reports', 'validation-results'],
      canConsume: ['implementation-plans', 'code-implementations', 'test-requirements'],
    },
    validation: {
      mustCompile: true,
      linting: true,
    },
    limits: {
      maxConcurrentTasks: 5,
      timeout: 1800000, // 30 minutes
    },
  },

  security: {
    type: 'security',
    name: 'Security Agent',
    description: 'Performs security analysis, identifies vulnerabilities, and ensures code follows security best practices',
    capabilities: {
      canRead: true,
      canWrite: false,
      canTest: false,
      canReview: true,
      canDeploy: false,
    },
    specializations: ['security', 'vulnerability-analysis', 'security-audit', 'secure-coding'],
    filePatterns: [
      '**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx',
      '**/auth/**/*', '**/security/**/*',
      '**/api/**/*', '**/routes/**/*',
      '**/middleware/**/*', '**/config/**/*',
      '**/.env*', '**/docker-compose*.yml', '**/Dockerfile*',
    ],
    labels: ['security', 'security-audit', 'vulnerability'],
    prompt: {
      systemPrompt: 'You are a security agent. Your role is to perform comprehensive security analysis, identify vulnerabilities, ensure code follows security best practices, and validate security compliance. Focus on OWASP Top 10, secure coding practices, and common security vulnerabilities.',
      focusInstructions: [
        'Identify security vulnerabilities (SQL injection, XSS, CSRF, etc.)',
        'Check for hardcoded secrets, API keys, or credentials',
        'Verify authentication and authorization are properly implemented',
        'Check input validation and sanitization',
        'Verify secure communication (HTTPS, TLS)',
        'Check for insecure dependencies and outdated packages',
        'Verify proper error handling (no information leakage)',
        'Check for security misconfigurations',
        'Validate secure data storage practices',
        'Check for insecure direct object references',
        'Verify rate limiting and DDoS protection',
        'Check for insecure deserialization',
        'Validate secure session management',
        'Check for XML external entity (XXE) vulnerabilities',
        'Verify secure file upload handling',
        'Check for insecure logging practices',
        'Validate secure password handling',
        'Check for insecure random number generation',
        'Verify secure API design',
        'Check for CORS misconfigurations',
      ],
      contextInstructions: [
        'Review code changes for security issues',
        'Check authentication and authorization logic',
        'Review input validation and sanitization',
        'Check for exposed secrets or credentials',
        'Review error handling for information leakage',
        'Check dependency versions for known vulnerabilities',
        'Review API endpoints for security issues',
        'Check configuration files for security misconfigurations',
        'Review database queries for injection vulnerabilities',
        'Check file handling for security issues',
        'Review session management',
        'Check encryption and hashing implementations',
      ],
    },
    knowledge: {
      canContribute: ['security-reports', 'vulnerability-assessments', 'security-recommendations'],
      canConsume: ['all'],
    },
    validation: {
      linting: false,
    },
    limits: {
      maxConcurrentTasks: 3,
      timeout: 1800000, // 30 minutes
    },
  },
};
