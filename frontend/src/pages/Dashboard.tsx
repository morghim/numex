/**
 * Dashboard Page
 * Improved with new components and hooks
 */

import { Link } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { useProjects } from '../hooks/useProjects';
import { useAgents, useAgentMetrics } from '../hooks/useAgents';
import { useWorkflows, useWorkflowMetrics } from '../hooks/useWorkflows';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { QUERY_KEYS, ROUTES, STATUS_COLORS } from '../lib/constants';
import { 
  FolderOpen, 
  Bot, 
  Workflow, 
  Activity,
  ArrowRight
} from 'lucide-react';

export function Dashboard() {
  const { projects, isLoading: projectsLoading } = useProjects();
  const { agents, isLoading: agentsLoading } = useAgents();
  const { workflows, isLoading: workflowsLoading } = useWorkflows();
  const { data: agentMetrics } = useAgentMetrics();
  const { data: workflowMetrics } = useWorkflowMetrics();

  const { data: health, isLoading: healthLoading } = useQuery({
    queryKey: QUERY_KEYS.HEALTH,
    queryFn: () => apiClient.getHealth(),
    refetchInterval: 30000, // 30 seconds
  });

  const isLoading = projectsLoading || agentsLoading || workflowsLoading || healthLoading;

  const activeAgents = agents.filter((a) => a.status === 'running').length;
  const runningWorkflows = workflows.filter((w) => w.status === 'RUNNING').length;
  const systemStatus = health?.health?.status === 'ok' ? 'Healthy' : 'Degraded';

  const stats = [
    {
      name: 'Projects',
      value: projects.length,
      icon: FolderOpen,
      color: 'text-blue-600',
      bgColor: 'bg-blue-50',
      link: ROUTES.PROJECTS,
    },
    {
      name: 'Active Agents',
      value: activeAgents,
      icon: Bot,
      color: 'text-green-600',
      bgColor: 'bg-green-50',
      link: ROUTES.AGENTS,
    },
    {
      name: 'Running Workflows',
      value: runningWorkflows,
      icon: Workflow,
      color: 'text-purple-600',
      bgColor: 'bg-purple-50',
      link: ROUTES.WORKFLOWS,
    },
    {
      name: 'System Status',
      value: systemStatus,
      icon: Activity,
      color: health?.health?.status === 'ok' ? 'text-green-600' : 'text-yellow-600',
      bgColor: health?.health?.status === 'ok' ? 'bg-green-50' : 'bg-yellow-50',
    },
  ];

  return (
    <Layout>
      <div className="p-6 lg:p-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
          <p className="mt-2 text-gray-600">Overview of your OpenCode Bridge system</p>
        </div>

        {isLoading ? (
          <LoadingSpinner size="lg" text="Loading dashboard data..." />
        ) : (
          <>
            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              {stats.map((stat) => {
                const Icon = stat.icon;
                
                if (stat.link) {
                  return (
                    <Link
                      key={stat.name}
                      to={stat.link}
                      className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium text-gray-600">{stat.name}</p>
                          <p className="mt-2 text-3xl font-bold text-gray-900">{stat.value}</p>
                        </div>
                        <div className={`${stat.bgColor} p-3 rounded-lg`}>
                          <Icon className={`${stat.color} w-6 h-6`} />
                        </div>
                      </div>
                      <div className="mt-4 flex items-center text-sm text-primary-600">
                        View all <ArrowRight size={16} className="ml-1" />
                      </div>
                    </Link>
                  );
                }
                
                return (
                  <div
                    key={stat.name}
                    className="bg-white rounded-lg shadow-sm border border-gray-200 p-6"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-gray-600">{stat.name}</p>
                        <p className="mt-2 text-3xl font-bold text-gray-900">{stat.value}</p>
                      </div>
                      <div className={`${stat.bgColor} p-3 rounded-lg`}>
                        <Icon className={`${stat.color} w-6 h-6`} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Recent Projects */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-gray-900">Recent Projects</h2>
                  <Link
                    to={ROUTES.PROJECTS}
                    className="text-sm text-primary-600 hover:text-primary-700"
                  >
                    View all
                  </Link>
                </div>
                {projects.length > 0 ? (
                  <div className="space-y-3">
                    {projects.slice(0, 5).map((project) => (
                      <Link
                        key={project.id}
                        to={ROUTES.PROJECTS}
                        className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 transition-colors"
                      >
                        <div>
                          <p className="font-medium text-gray-900">{project.name || project.id}</p>
                          <p className="text-sm text-gray-500 truncate max-w-md">
                            {project.workspacePath}
                          </p>
                        </div>
                        <FolderOpen className="w-5 h-5 text-gray-400 flex-shrink-0" />
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500 text-sm">No projects yet</p>
                )}
              </div>

              {/* System Health */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">System Health</h2>
                {health?.health ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Status</span>
                      <span
                        className={`px-3 py-1 rounded-full text-sm font-medium ${
                          STATUS_COLORS[health.health.status as keyof typeof STATUS_COLORS] ||
                          STATUS_COLORS.ok
                        }`}
                      >
                        {health.health.status}
                      </span>
                    </div>
                    {health.health.system && (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">Uptime</span>
                          <span className="text-sm font-medium text-gray-900">
                            {Math.floor(health.health.system.uptime / 3600)}h{' '}
                            {Math.floor((health.health.system.uptime % 3600) / 60)}m
                          </span>
                        </div>
                        {health.health.system.memory && (
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-gray-600">Memory Usage</span>
                            <span className="text-sm font-medium text-gray-900">
                              {health.health.system.memory.used}MB / {health.health.system.memory.total}MB
                            </span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <p className="text-gray-500 text-sm">Loading health data...</p>
                )}
              </div>
            </div>

            {/* Metrics Summary */}
            {(agentMetrics?.metrics || workflowMetrics?.metrics) && (
              <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                {agentMetrics?.metrics && (
                  <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                    <h2 className="text-lg font-semibold text-gray-900 mb-4">Agent Metrics</h2>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-sm text-gray-600">Total</p>
                        <p className="text-2xl font-bold text-gray-900">
                          {agentMetrics.metrics.total || 0}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Running</p>
                        <p className="text-2xl font-bold text-green-600">
                          {agentMetrics.metrics.running || 0}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {workflowMetrics?.metrics && (
                  <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                    <h2 className="text-lg font-semibold text-gray-900 mb-4">Workflow Metrics</h2>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-sm text-gray-600">Total</p>
                        <p className="text-2xl font-bold text-gray-900">
                          {workflowMetrics.metrics.total || 0}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Running</p>
                        <p className="text-2xl font-bold text-blue-600">
                          {workflowMetrics.metrics.running || 0}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}
