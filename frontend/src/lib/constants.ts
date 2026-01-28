/**
 * Application Constants
 */

export const API_BASE_URL = (import.meta as any).env?.VITE_API_URL || '/api';

export const ROUTES = {
  LOGIN: '/login',
  DASHBOARD: '/dashboard',
  PROJECTS: '/projects',
  TASKS: '/tasks',
  AGENTS: '/agents',
  WORKFLOWS: '/workflows',
  SETTINGS: '/settings',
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
  TASKS: ['tasks'] as const,
  TASK: (id: string) => ['tasks', id] as const,
  SETTINGS: ['settings'] as const,
  HEALTH: ['health'] as const,
} as const;

export const REFETCH_INTERVALS = {
  AGENTS: 5000, // 5 seconds
  WORKFLOWS: 10000, // 10 seconds
  HEALTH: 30000, // 30 seconds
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
  // Task statuses
  'pending': 'bg-yellow-100 text-yellow-800',
  'in_progress': 'bg-blue-100 text-blue-800',
  'completed': 'bg-green-100 text-green-800',
  'failed': 'bg-red-100 text-red-800',
  'cancelled': 'bg-gray-100 text-gray-800',
  'blocked': 'bg-orange-100 text-orange-800',
  // Health statuses
  ok: 'bg-green-100 text-green-800',
  degraded: 'bg-yellow-100 text-yellow-800',
} as const;
