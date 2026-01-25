/**
 * Dashboard Page
 * Overview of system status and quick actions
 */

import { useQuery } from '@tanstack/react-query';
import { Layout } from '../components/Layout';
import { api } from '../lib/api';
import { 
  FolderOpen, 
  Bot, 
  Workflow, 
  Activity
} from 'lucide-react';

export function Dashboard() {
  const { data: projects } = useQuery({
    queryKey: ['projects'],
    queryFn: () => api.getProjects(),
  });

  const { data: agents } = useQuery({
    queryKey: ['agents'],
    queryFn: () => api.getAgents(),
  });

  const { data: workflows } = useQuery({
    queryKey: ['workflows'],
    queryFn: () => api.getWorkflows(),
  });

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: () => api.getHealth(),
  });

  const stats = [
    {
      name: 'Projects',
      value: projects?.projects?.length || 0,
      icon: FolderOpen,
      color: 'text-blue-600',
      bgColor: 'bg-blue-50',
    },
    {
      name: 'Active Agents',
      value: agents?.agents?.filter((a: any) => a.status === 'running').length || 0,
      icon: Bot,
      color: 'text-green-600',
      bgColor: 'bg-green-50',
    },
    {
      name: 'Running Workflows',
      value: workflows?.workflows?.filter((w: any) => w.status === 'RUNNING').length || 0,
      icon: Workflow,
      color: 'text-purple-600',
      bgColor: 'bg-purple-50',
    },
    {
      name: 'System Status',
      value: health?.health?.status === 'ok' ? 'Healthy' : 'Degraded',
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

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {stats.map((stat) => {
            const Icon = stat.icon;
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
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent Projects</h2>
            {projects?.projects?.length > 0 ? (
              <div className="space-y-3">
                {projects.projects.slice(0, 5).map((project: any) => (
                  <div
                    key={project.id}
                    className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    <div>
                      <p className="font-medium text-gray-900">{project.name || project.id}</p>
                      <p className="text-sm text-gray-500">{project.workspacePath}</p>
                    </div>
                    <FolderOpen className="w-5 h-5 text-gray-400" />
                  </div>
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
                      health.health.status === 'ok'
                        ? 'bg-green-100 text-green-800'
                        : 'bg-yellow-100 text-yellow-800'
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
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Memory Usage</span>
                      <span className="text-sm font-medium text-gray-900">
                        {health.health.system.memory?.used}MB / {health.health.system.memory?.total}MB
                      </span>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <p className="text-gray-500 text-sm">Loading health data...</p>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
