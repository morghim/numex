/**
 * Agents Page
 * Improved with new components and hooks
 */

import { Layout } from '../components/Layout';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { useAgents, useAgentMetrics } from '../hooks/useAgents';
import { Bot, Square, CheckCircle, XCircle, Clock } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { STATUS_COLORS } from '../lib/constants';
import { getErrorMessage } from '../lib/utils';

export function Agents() {
  const { agents, isLoading, error, stopAgent, isStopping, stopError } = useAgents();
  const { data: metrics, isLoading: metricsLoading } = useAgentMetrics();

  const getStatusIcon = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'running':
        return <CheckCircle size={16} className="text-green-600" />;
      case 'stopped':
        return <Square size={16} className="text-gray-600" />;
      case 'error':
        return <XCircle size={16} className="text-red-600" />;
      default:
        return <Clock size={16} className="text-yellow-600" />;
    }
  };

  const handleStopAgent = async (id: string) => {
    if (!confirm('Are you sure you want to stop this agent?')) return;
    try {
      await stopAgent(id);
    } catch (error) {
      console.error('Stop agent error:', error);
    }
  };

  return (
    <Layout>
      <div className="p-6 lg:p-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Agents</h1>
          <p className="mt-2 text-gray-600">Monitor and manage your agents</p>
        </div>

        {error && (
          <Alert variant="error" className="mb-6">
            {getErrorMessage(error)}
          </Alert>
        )}

        {stopError && (
          <Alert variant="error" className="mb-6">
            Failed to stop agent: {getErrorMessage(stopError)}
          </Alert>
        )}

        {/* Metrics Summary */}
        {!metricsLoading && metrics?.metrics && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <p className="text-sm font-medium text-gray-600">Total Agents</p>
              <p className="mt-2 text-2xl font-bold text-gray-900">
                {metrics.metrics.total || 0}
              </p>
            </div>
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <p className="text-sm font-medium text-gray-600">Running</p>
              <p className="mt-2 text-2xl font-bold text-green-600">
                {metrics.metrics.running || 0}
              </p>
            </div>
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <p className="text-sm font-medium text-gray-600">Stopped</p>
              <p className="mt-2 text-2xl font-bold text-gray-600">
                {metrics.metrics.stopped || 0}
              </p>
            </div>
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <p className="text-sm font-medium text-gray-600">Errors</p>
              <p className="mt-2 text-2xl font-bold text-red-600">
                {metrics.metrics.errors || 0}
              </p>
            </div>
          </div>
        )}

        {/* Agents List */}
        {isLoading ? (
          <LoadingSpinner size="lg" text="Loading agents..." />
        ) : agents.length > 0 ? (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Agent
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Workspace
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Last Activity
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {agents.map((agent) => (
                    <tr key={agent.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <Bot className="w-5 h-5 text-primary-600 mr-3 flex-shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-gray-900 truncate">
                              {agent.name || agent.id}
                            </div>
                            {agent.taskId && (
                              <div className="text-sm text-gray-500 truncate">
                                Task: {agent.taskId}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900 font-mono truncate max-w-xs">
                          {agent.workspacePath || '-'}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            STATUS_COLORS[agent.status as keyof typeof STATUS_COLORS] ||
                            STATUS_COLORS.pending
                          }`}
                        >
                          {getStatusIcon(agent.status)}
                          <span className="ml-1.5">{agent.status || 'Unknown'}</span>
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {agent.lastActivity
                          ? formatDistanceToNow(new Date(agent.lastActivity), { addSuffix: true })
                          : '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        {agent.status === 'running' && (
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => handleStopAgent(agent.id)}
                            isLoading={isStopping}
                            disabled={isStopping}
                          >
                            <Square size={14} className="mr-1" />
                            Stop
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="text-center py-12 bg-white rounded-lg border border-gray-200">
            <Bot className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No agents found</h3>
            <p className="text-gray-600">Agents will appear here when they are created</p>
          </div>
        )}
      </div>
    </Layout>
  );
}
