/**
 * Application Constants
 */

export const API_BASE_URL = (import.meta as any).env?.VITE_API_URL || '/api';

export const ROUTES = {
  LOGIN: '/login',
  DASHBOARD: '/dashboard',
  PROJECTS: '/projects',
  AGENTS: '/agents',
  WORKFLOWS: '/workflows',
  SETTINGS: '/settings',
  ANALYTICS: '/analytics',
} as const;

export const QUERY_KEYS = {
  AUTH: ['auth'] as const,
  USER: ['auth', 'user'] as const,
  PROJECTS: ['projects'] as const,
  PROJECT: (id: string) => ['projects', id] as const,
  AGENTS: ['agents'] as const,
  AGENT: (id: string) => ['agents', id] as const,
  AGENT_METRICS: ['agents', 'metrics'] as const,
  WORKFLOWS: ['workflows'] as const,
  WORKFLOW: (id: string) => ['workflows', id] as const,
  WORKFLOW_METRICS: ['workflows', 'metrics'] as const,
  SETTINGS: ['settings'] as const,
  HEALTH: ['health'] as const,
  ANALYTICS_DASHBOARD: ['analytics', 'dashboard'] as const,
  ANALYTICS_AGENTS: ['analytics', 'agents'] as const,
  ANALYTICS_AGENT: (id: string) => ['analytics', 'agents', id] as const,
  ANALYTICS_TASK_TRENDS: ['analytics', 'tasks', 'trends'] as const,
  ANALYTICS_TASK: (id: string) => ['analytics', 'tasks', id] as const,
  ANALYTICS_COSTS: ['analytics', 'costs'] as const,
  ANALYTICS_COST_TRENDS: ['analytics', 'costs', 'trends'] as const,
  ANALYTICS_EFFICIENCY: ['analytics', 'efficiency'] as const,
  ANALYTICS_REPORT: ['analytics', 'report'] as const,
} as const;

export const REFETCH_INTERVALS = {
  AGENTS: 5000, // 5 seconds
  WORKFLOWS: 10000, // 10 seconds
  HEALTH: 30000, // 30 seconds
  ANALYTICS: 30000, // 30 seconds
} as const;

export const STATUS_COLORS = {
  // Agent statuses
  running: 'bg-green-100 text-green-800',
  stopped: 'bg-gray-100 text-gray-800',
  error: 'bg-red-100 text-red-800',
  pending: 'bg-yellow-100 text-yellow-800',
  // Workflow statuses
  RUNNING: 'bg-blue-100 text-blue-800',
  COMPLETED: 'bg-green-100 text-green-800',
  FAILED: 'bg-red-100 text-red-800',
  CANCELLED: 'bg-gray-100 text-gray-800',
  TERMINATED: 'bg-gray-100 text-gray-800',
  // Health statuses
  ok: 'bg-green-100 text-green-800',
  degraded: 'bg-yellow-100 text-yellow-800',
} as const;
