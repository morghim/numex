/**
 * API Types
 * TypeScript types for all API requests and responses
 */

// Common types
export interface ApiError {
  error: string;
  message?: string;
  code?: string;
  details?: Record<string, any>;
}

export interface ApiResponse<T> {
  data?: T;
  error?: ApiError;
  message?: string;
}

// Auth types
export interface User {
  id: string;
  username: string;
  email: string;
  fullName?: string;
  role: string;
  status: 'active' | 'inactive' | 'locked';
  createdAt: string;
  updatedAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  user: User;
  tokens: AuthTokens;
}

export interface RefreshTokenResponse {
  accessToken: string;
  expiresAt: number;
}

// Project types
export interface Project {
  id: string;
  name: string;
  githubRepo?: string;
  workspacePath: string;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProjectWithAgents extends Project {
  agents: Agent[];
}

export interface CreateProjectRequest {
  workspacePath: string;
  name?: string;
  githubRepo?: string;
  description?: string;
}

export interface ProjectsResponse {
  projects: Project[];
}

export interface ProjectResponse {
  project: ProjectWithAgents;
}

// Agent types
export interface Agent {
  id: string;
  name?: string;
  taskId?: string;
  workspacePath?: string;
  status: 'running' | 'stopped' | 'error' | 'pending';
  lastActivity?: string;
  createdAt?: string;
}

export interface AgentsResponse {
  agents: Agent[];
}

export interface AgentResponse {
  agent: Agent;
}

export interface AgentMetrics {
  total: number;
  running: number;
  stopped: number;
  errors: number;
}

export interface AgentMetricsResponse {
  metrics: AgentMetrics;
}

// Workflow types
export interface Workflow {
  id: string;
  name?: string;
  status: 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  startedAt?: string;
  completedAt?: string;
  duration?: number;
}

export interface WorkflowsResponse {
  workflows: Workflow[];
}

export interface WorkflowResponse {
  workflow: Workflow;
}

export interface WorkflowMetrics {
  total: number;
  running: number;
  completed: number;
  failed: number;
  terminated?: number;
}

export interface WorkflowMetricsResponse {
  metrics: WorkflowMetrics;
}

// Settings types
export interface Settings {
  workspace?: {
    path: string;
  };
  api?: {
    port: number;
  };
  temporal?: {
    address?: string;
    namespace?: string;
  };
}

export interface SettingsResponse {
  settings: Settings;
}

export interface HealthStatus {
  status: 'ok' | 'degraded' | 'error';
  timestamp: string;
  system?: {
    uptime: number;
    memory?: {
      used: number;
      total: number;
    };
  };
}

export interface HealthResponse {
  health: HealthStatus;
}

// Analytics types
export interface DashboardMetrics {
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
  averageCompletionTime: number;
  totalCost: number;
  topAgents: Array<{ agentId: string; successRate: number }>;
}

export interface AgentPerformanceMetrics {
  agentId: string;
  successRate: number;
  averageCompletionTime: number;
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
  efficiency: number;
}

export interface TaskTrend {
  date: string;
  completed: number;
  failed: number;
  total: number;
}

export interface CostTrend {
  date: string;
  cost: number;
  currency: string;
}

export interface EfficiencyMetrics {
  averageTasksPerHour: number;
  averageCompletionTime: number;
  peakEfficiencyHour: number;
  totalResourceUsage: {
    tokens: number;
    apiCalls: number;
  };
}

export interface AnalyticsReport {
  dashboard: DashboardMetrics;
  agents: AgentPerformanceMetrics[];
  taskTrends: TaskTrend[];
  costTrends: CostTrend[];
  efficiency: EfficiencyMetrics;
  generatedAt: string;
  timeRange: { start: string; end: string } | null;
}

export interface AnalyticsDashboardResponse {
  dashboard: DashboardMetrics;
}

export interface AnalyticsAgentsResponse {
  agents: AgentPerformanceMetrics[];
}

export interface AnalyticsAgentResponse {
  metrics: AgentPerformanceMetrics;
}

export interface AnalyticsTaskTrendsResponse {
  trends: TaskTrend[];
}

export interface AnalyticsTaskResponse {
  metrics: {
    taskId: string;
    duration: number;
    success: boolean;
    agentId: string;
    resourceUsage?: {
      tokens?: number;
      apiCalls?: number;
    };
  };
}

export interface AnalyticsCostsResponse {
  costs: Array<{
    date: string;
    agentId?: string;
    projectId?: string;
    cost: number;
    currency: string;
    breakdown?: Array<{
      model: string;
      tokens: number;
      cost: number;
    }>;
  }>;
}

export interface AnalyticsCostTrendsResponse {
  trends: CostTrend[];
}

export interface AnalyticsEfficiencyResponse {
  efficiency: EfficiencyMetrics;
}

export interface AnalyticsReportResponse {
  report: AnalyticsReport;
}
