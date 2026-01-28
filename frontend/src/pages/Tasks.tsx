/**
 * Tasks Page
 * Display tasks with real-time WebSocket updates
 */

import { useState } from 'react';
import { Layout } from '../components/Layout';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { useTasks } from '../hooks/useTasks';
import { useProjects } from '../hooks/useProjects';
import { STATUS_COLORS, ROUTES } from '../lib/constants';
import { getErrorMessage } from '../lib/utils';
import { 
  CheckSquare, 
  Clock, 
  AlertCircle, 
  CheckCircle2,
  XCircle,
  Ban,
  Wifi,
  WifiOff
} from 'lucide-react';
import type { Task } from '../types/api';

export function Tasks() {
  const { projects } = useProjects();
  const [selectedProject, setSelectedProject] = useState<string>('');
  const [selectedState, setSelectedState] = useState<string>('');
  const [selectedWorkspace, setSelectedWorkspace] = useState<string>('');

  // Get workspace path from selected project or use first project
  const workspacePath = selectedWorkspace || 
    (selectedProject ? projects.find(p => p.id === selectedProject)?.workspacePath : '') ||
    (projects.length > 0 ? projects[0].workspacePath : '');

  // Get tasks with real-time updates
  const {
    tasks,
    isLoading,
    error,
    wsStatus,
    updateTaskState,
    isUpdatingState,
  } = useTasks({
    workspacePath,
    state: selectedState || undefined,
    projectId: selectedProject || undefined,
    enabled: !!workspacePath,
  });

  const handleStateChange = async (taskId: string, newState: string) => {
    try {
      await updateTaskState({ id: taskId, state: newState });
    } catch (error) {
      console.error('Failed to update task state:', error);
    }
  };

  const getStateIcon = (state: string) => {
    switch (state) {
      case 'completed':
        return <CheckCircle2 size={16} className="text-green-600" />;
      case 'failed':
        return <XCircle size={16} className="text-red-600" />;
      case 'blocked':
        return <Ban size={16} className="text-orange-600" />;
      case 'in_progress':
        return <Clock size={16} className="text-blue-600" />;
      default:
        return <AlertCircle size={16} className="text-yellow-600" />;
    }
  };

  const stateOptions = [
    { value: '', label: 'All States' },
    { value: 'pending', label: 'Pending' },
    { value: 'in_progress', label: 'In Progress' },
    { value: 'completed', label: 'Completed' },
    { value: 'failed', label: 'Failed' },
    { value: 'cancelled', label: 'Cancelled' },
    { value: 'blocked', label: 'Blocked' },
  ];

  return (
    <Layout>
      <div className="p-6 lg:p-8">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Tasks</h1>
            <p className="mt-2 text-gray-600">
              Manage tasks with real-time status updates
            </p>
          </div>
          <div className="flex items-center space-x-3">
            {wsStatus === 'connected' ? (
              <div className="flex items-center space-x-2 px-3 py-1.5 bg-green-50 rounded-lg border border-green-200">
                <Wifi size={16} className="text-green-600" />
                <span className="text-sm font-medium text-green-700">Real-time</span>
              </div>
            ) : (
              <div className="flex items-center space-x-2 px-3 py-1.5 bg-gray-50 rounded-lg border border-gray-200">
                <WifiOff size={16} className="text-gray-400" />
                <span className="text-sm font-medium text-gray-500">
                  {wsStatus === 'connecting' ? 'Connecting...' : 'Offline'}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="mb-6 bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Workspace
              </label>
              <select
                value={selectedWorkspace}
                onChange={(e) => setSelectedWorkspace(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              >
                <option value="">All Workspaces</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.workspacePath}>
                    {project.name || project.id} ({project.workspacePath})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Project
              </label>
              <select
                value={selectedProject}
                onChange={(e) => setSelectedProject(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                disabled={!selectedWorkspace && projects.length === 0}
              >
                <option value="">All Projects</option>
                {projects
                  .filter((p) => !selectedWorkspace || p.workspacePath === selectedWorkspace)
                  .map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name || project.id}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                State
              </label>
              <select
                value={selectedState}
                onChange={(e) => setSelectedState(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              >
                {stateOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {error && (
          <Alert variant="error" className="mb-6" onClose={() => {}}>
            {getErrorMessage(error)}
          </Alert>
        )}

        {isLoading ? (
          <LoadingSpinner size="lg" text="Loading tasks..." />
        ) : tasks.length > 0 ? (
          <div className="space-y-4">
            {tasks.map((task: Task) => (
              <div
                key={task.id}
                className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-3 mb-2">
                      {getStateIcon(task.state)}
                      <h3 className="text-lg font-semibold text-gray-900">
                        {task.title}
                      </h3>
                      <span
                        className={`px-2 py-1 rounded-full text-xs font-medium ${
                          STATUS_COLORS[task.state as keyof typeof STATUS_COLORS] ||
                          STATUS_COLORS.pending
                        }`}
                      >
                        {task.state}
                      </span>
                    </div>

                    {task.description && (
                      <p className="text-sm text-gray-600 mb-4 line-clamp-2">
                        {task.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-4 text-sm text-gray-500">
                      {task.projectId && (
                        <span>Project: {task.projectId}</span>
                      )}
                      {task.assignedAgent && (
                        <span>Agent: {task.assignedAgent}</span>
                      )}
                      {task.priority && (
                        <span>Priority: {task.priority}</span>
                      )}
                      {task.createdAt && (
                        <span>
                          Created: {new Date(task.createdAt).toLocaleDateString()}
                        </span>
                      )}
                      {task.updatedAt && (
                        <span>
                          Updated: {new Date(task.updatedAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    {task.filesToModify && task.filesToModify.length > 0 && (
                      <div className="mt-3">
                        <p className="text-xs font-medium text-gray-700 mb-1">
                          Files to Modify:
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {task.filesToModify.slice(0, 5).map((file, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-1 bg-blue-50 text-blue-700 rounded text-xs"
                            >
                              {file}
                            </span>
                          ))}
                          {task.filesToModify.length > 5 && (
                            <span className="px-2 py-1 bg-gray-50 text-gray-600 rounded text-xs">
                              +{task.filesToModify.length - 5} more
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="ml-4 flex flex-col space-y-2">
                    {task.state !== 'completed' && task.state !== 'cancelled' && (
                      <select
                        value={task.state}
                        onChange={(e) => handleStateChange(task.id, e.target.value)}
                        disabled={isUpdatingState}
                        className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:opacity-50"
                      >
                        {stateOptions
                          .filter((opt) => opt.value && opt.value !== task.state)
                          .map((option) => (
                            <option key={option.value} value={option.value}>
                              Change to {option.label}
                            </option>
                          ))}
                      </select>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-12 bg-white rounded-lg border border-gray-200">
            <CheckSquare className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No tasks found</h3>
            <p className="text-gray-600 mb-6">
              {workspacePath
                ? 'No tasks match your current filters'
                : 'Select a workspace to view tasks'}
            </p>
            {projects.length === 0 && (
              <Button onClick={() => window.location.href = ROUTES.PROJECTS}>
                Create Project
              </Button>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}
