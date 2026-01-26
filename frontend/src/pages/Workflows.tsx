/**
 * Workflows Page
 * Improved with new components and hooks
 */

import { Layout } from '../components/Layout';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { useWorkflows, useWorkflowMetrics } from '../hooks/useWorkflows';
import { Workflow, Square, Play, CheckCircle, XCircle, Clock } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { STATUS_COLORS } from '../lib/constants';
import { getErrorMessage } from '../lib/utils';

export function Workflows() {
  const {
    workflows,
    isLoading,
    error,
    terminateWorkflow,
    isTerminating,
    terminateError,
  } = useWorkflows();
  const { data: metrics, isLoading: metricsLoading } = useWorkflowMetrics();

  const getStatusIcon = (status: string) => {
    switch (status?.toUpperCase()) {
      case 'RUNNING':
        return <Play size={16} className="text-blue-600" />;
      case 'COMPLETED':
        return <CheckCircle size={16} className="text-green-600" />;
      case 'FAILED':
        return <XCircle size={16} className="text-red-600" />;
      case 'CANCELLED':
      case 'TERMINATED':
        return <Square size={16} className="text-gray-600" />;
      default:
        return <Clock size={16} className="text-yellow-600" />;
    }
  };

  const handleTerminate = async (id: string) => {
    if (!confirm('Are you sure you want to terminate this workflow?')) return;
    try {
      await terminateWorkflow(id);
    } catch (error) {
      console.error('Terminate workflow error:', error);
    }
  };

  return (
    <Layout>
      <div className="p-6 lg:p-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Workflows</h1>
          <p className="mt-2 text-gray-600">Monitor Temporal workflows</p>
        </div>

        {error && (
          <Alert variant="error" className="mb-6">
            {getErrorMessage(error)}
          </Alert>
        )}

        {terminateError && (
          <Alert variant="error" className="mb-6">
            Failed to terminate workflow: {getErrorMessage(terminateError)}
          </Alert>
        )}

        {/* Metrics Summary */}
        {!metricsLoading && metrics?.metrics && (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-6 mb-8">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <p className="text-sm font-medium text-gray-600">Total</p>
              <p className="mt-2 text-2xl font-bold text-gray-900">
                {metrics.metrics.total || 0}
              </p>
            </div>
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <p className="text-sm font-medium text-gray-600">Running</p>
              <p className="mt-2 text-2xl font-bold text-blue-600">
                {metrics.metrics.running || 0}
              </p>
            </div>
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <p className="text-sm font-medium text-gray-600">Completed</p>
              <p className="mt-2 text-2xl font-bold text-green-600">
                {metrics.metrics.completed || 0}
              </p>
            </div>
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <p className="text-sm font-medium text-gray-600">Failed</p>
              <p className="mt-2 text-2xl font-bold text-red-600">
                {metrics.metrics.failed || 0}
              </p>
            </div>
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <p className="text-sm font-medium text-gray-600">Terminated</p>
              <p className="mt-2 text-2xl font-bold text-gray-600">
                {metrics.metrics.terminated || 0}
              </p>
            </div>
          </div>
        )}

        {/* Workflows List */}
        {isLoading ? (
          <LoadingSpinner size="lg" text="Loading workflows..." />
        ) : workflows.length > 0 ? (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Workflow
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Type
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Started
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Duration
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {workflows.map((workflow) => (
                    <tr key={workflow.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <Workflow className="w-5 h-5 text-primary-600 mr-3 flex-shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-gray-900 font-mono truncate max-w-xs">
                              {workflow.id}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">
                          {workflow.name || '-'}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            STATUS_COLORS[workflow.status as keyof typeof STATUS_COLORS] ||
                            STATUS_COLORS.pending
                          }`}
                        >
                          {getStatusIcon(workflow.status)}
                          <span className="ml-1.5">{workflow.status || 'Unknown'}</span>
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {workflow.startedAt
                          ? formatDistanceToNow(new Date(workflow.startedAt), { addSuffix: true })
                          : '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {workflow.duration
                          ? `${Math.round(workflow.duration / 1000)}s`
                          : '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        {workflow.status === 'RUNNING' && (
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => handleTerminate(workflow.id)}
                            isLoading={isTerminating}
                            disabled={isTerminating}
                          >
                            <Square size={14} className="mr-1" />
                            Terminate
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
            <Workflow className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No workflows found</h3>
            <p className="text-gray-600">Workflows will appear here when they are started</p>
          </div>
        )}
      </div>
    </Layout>
  );
}
