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

// Task types
export interface Task {
  id: string;
  projectId: string;
  githubItemId: string | null;
  githubIssueNumber: number | null;
  title: string;
  description: string | null;
  state: string;
  priority: string | null;
  assignedAgent: string | null;
  workspacePath: string | null;
  sessionId: string | null;
  filesToModify: string[];
  filesToRead: string[];
  filesToIgnore: string[];
  dependencies: string[];
  blockers: string[];
  createdAt: string;
  updatedAt: string;
  agent?: {
    id: string;
    type: string;
    name: string;
  } | null;
}

export interface TasksResponse {
  tasks: Task[];
}

export interface TaskResponse {
  task: Task;
}

export interface CreateTaskRequest {
  workspacePath: string;
  projectId: string;
  title: string;
  description?: string | null;
  state?: string;
  priority?: string | null;
  githubItemId?: string | null;
  githubIssueNumber?: number | null;
  filesToModify?: string[];
  filesToRead?: string[];
  filesToIgnore?: string[];
  dependencies?: string[];
  blockers?: string[];
}

export interface UpdateTaskStateRequest {
  state: string;
}

export interface UpdateTaskRequest {
  title?: string;
  description?: string | null;
  state?: string;
  priority?: string | null;
  assignedAgent?: string | null;
  filesToModify?: string[];
  filesToRead?: string[];
  filesToIgnore?: string[];
  dependencies?: string[];
  blockers?: string[];
}

// WebSocket message types
export interface WebSocketMessage {
  type: 'connected' | 'subscribed' | 'unsubscribed' | 'task.update' | 'error' | 'pong';
  clientId?: string;
  event?: TaskUpdateEvent;
  error?: string;
  timestamp: string;
  projectId?: string;
  workspacePath?: string;
}

export interface TaskUpdateEvent {
  type: 'task.created' | 'task.updated' | 'task.state-changed' | 'task.deleted';
  task: Task;
  previousState?: string;
  workspacePath: string;
  projectId: string;
}
