/**
 * Analytics Page
 * Comprehensive analytics and reporting dashboard
 */

import { useState } from 'react';
import { Layout } from '../components/Layout';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import {
  useAnalyticsDashboard,
  useAnalyticsAgents,
  useAnalyticsTaskTrends,
  useAnalyticsCostTrends,
  useAnalyticsEfficiency,
  useAnalyticsReport,
} from '../hooks/useAnalytics';
import {
  BarChart3,
  TrendingUp,
  Clock,
  DollarSign,
  Users,
  CheckCircle2,
  XCircle,
  Activity,
} from 'lucide-react';

export function Analytics() {
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [groupBy, setGroupBy] = useState<'day' | 'week' | 'month'>('day');

  // Calculate date range
  const getDateRange = () => {
    const end = new Date();
    let start = new Date();
    
    switch (timeRange) {
      case '7d':
        start.setDate(end.getDate() - 7);
        break;
      case '30d':
        start.setDate(end.getDate() - 30);
        break;
      case '90d':
        start.setDate(end.getDate() - 90);
        break;
      case 'all':
        start = new Date(0); // Beginning of time
        break;
    }
    
    return { start: start.toISOString(), end: end.toISOString() };
  };

  const dateRange = getDateRange();
  const params = {
    ...dateRange,
    groupBy,
  };

  const { data: dashboard, isLoading: dashboardLoading } = useAnalyticsDashboard();
  const { data: agents, isLoading: agentsLoading } = useAnalyticsAgents(params);
  const { data: taskTrends, isLoading: trendsLoading } = useAnalyticsTaskTrends(params);
  const { data: costTrends, isLoading: costLoading } = useAnalyticsCostTrends(params);
  const { data: efficiency, isLoading: efficiencyLoading } = useAnalyticsEfficiency(params);

  const isLoading = dashboardLoading || agentsLoading || trendsLoading || costLoading || efficiencyLoading;

  const dashboardData = dashboard?.dashboard;
  const agentsData = agents?.agents || [];
  const trendsData = taskTrends?.trends || [];
  const costsData = costTrends?.trends || [];
  const efficiencyData = efficiency?.efficiency;

  const successRate = dashboardData
    ? (dashboardData.completedTasks / Math.max(dashboardData.totalTasks, 1)) * 100
    : 0;

  return (
    <Layout>
      <div className="p-6 lg:p-8">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Analytics & Reporting</h1>
            <p className="mt-2 text-gray-600">Agent performance, task completion rates, and efficiency metrics</p>
          </div>
          <div className="flex gap-4">
            <select
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value as any)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="all">All time</option>
            </select>
            <select
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as any)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            >
              <option value="day">By Day</option>
              <option value="week">By Week</option>
              <option value="month">By Month</option>
            </select>
          </div>
        </div>

        {isLoading ? (
          <LoadingSpinner size="lg" text="Loading analytics data..." />
        ) : (
          <>
            {/* Key Metrics Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Total Tasks</p>
                    <p className="mt-2 text-3xl font-bold text-gray-900">
                      {dashboardData?.totalTasks || 0}
                    </p>
                    <p className="mt-1 text-sm text-gray-500">
                      {dashboardData?.completedTasks || 0} completed
                    </p>
                  </div>
                  <div className="bg-blue-50 p-3 rounded-lg">
                    <BarChart3 className="w-6 h-6 text-blue-600" />
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Success Rate</p>
                    <p className="mt-2 text-3xl font-bold text-gray-900">
                      {successRate.toFixed(1)}%
                    </p>
                    <p className="mt-1 text-sm text-gray-500">
                      {dashboardData?.failedTasks || 0} failed
                    </p>
                  </div>
                  <div className="bg-green-50 p-3 rounded-lg">
                    <CheckCircle2 className="w-6 h-6 text-green-600" />
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Avg Completion Time</p>
                    <p className="mt-2 text-3xl font-bold text-gray-900">
                      {dashboardData?.averageCompletionTime
                        ? `${(dashboardData.averageCompletionTime / 1000 / 60).toFixed(1)}m`
                        : '0m'}
                    </p>
                    <p className="mt-1 text-sm text-gray-500">Per task</p>
                  </div>
                  <div className="bg-purple-50 p-3 rounded-lg">
                    <Clock className="w-6 h-6 text-purple-600" />
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Total Cost</p>
                    <p className="mt-2 text-3xl font-bold text-gray-900">
                      ${dashboardData?.totalCost?.toFixed(2) || '0.00'}
                    </p>
                    <p className="mt-1 text-sm text-gray-500">All time</p>
                  </div>
                  <div className="bg-yellow-50 p-3 rounded-lg">
                    <DollarSign className="w-6 h-6 text-yellow-600" />
                  </div>
                </div>
              </div>
            </div>

            {/* Agent Performance Table */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <Users className="w-5 h-5" />
                  Agent Performance
                </h2>
              </div>
              {agentsData.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Agent ID
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Success Rate
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Total Tasks
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Avg Time
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Efficiency
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {agentsData.map((agent) => (
                        <tr key={agent.agentId} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                            {agent.agentId}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm">
                            <div className="flex items-center gap-2">
                              <span className="font-medium">{agent.successRate.toFixed(1)}%</span>
                              <div className="w-24 bg-gray-200 rounded-full h-2">
                                <div
                                  className="bg-green-600 h-2 rounded-full"
                                  style={{ width: `${agent.successRate}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {agent.totalTasks}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {agent.averageCompletionTime
                              ? `${(agent.averageCompletionTime / 1000 / 60).toFixed(1)}m`
                              : 'N/A'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {agent.efficiency.toFixed(2)} tasks/hr
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-gray-500 text-center py-8">No agent performance data available</p>
              )}
            </div>

            {/* Efficiency Metrics */}
            {efficiencyData && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <Activity className="w-5 h-5" />
                    Efficiency Metrics
                  </h3>
                  <div className="space-y-4">
                    <div>
                      <p className="text-sm text-gray-600">Average Tasks Per Hour</p>
                      <p className="text-2xl font-bold text-gray-900">
                        {efficiencyData.averageTasksPerHour.toFixed(2)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Peak Efficiency Hour</p>
                      <p className="text-2xl font-bold text-gray-900">
                        {efficiencyData.peakEfficiencyHour}:00
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Total Resource Usage</p>
                      <div className="mt-2 space-y-1">
                        <p className="text-sm text-gray-900">
                          Tokens: {efficiencyData.totalResourceUsage.tokens.toLocaleString()}
                        </p>
                        <p className="text-sm text-gray-900">
                          API Calls: {efficiencyData.totalResourceUsage.apiCalls.toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <TrendingUp className="w-5 h-5" />
                    Task Trends
                  </h3>
                  {trendsData.length > 0 ? (
                    <div className="space-y-2">
                      {trendsData.slice(-5).reverse().map((trend, idx) => (
                        <div key={idx} className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
                          <span className="text-sm text-gray-600">{trend.date}</span>
                          <div className="flex items-center gap-4">
                            <span className="text-sm text-green-600">{trend.completed} completed</span>
                            <span className="text-sm text-red-600">{trend.failed} failed</span>
                            <span className="text-sm font-medium text-gray-900">{trend.total} total</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-gray-500 text-center py-4">No trend data available</p>
                  )}
                </div>
              </div>
            )}

            {/* Cost Trends */}
            {costsData.length > 0 && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <DollarSign className="w-5 h-5" />
                  Cost Trends
                </h3>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Date
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Cost
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Currency
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {costsData.slice(0, 10).map((cost, idx) => (
                        <tr key={idx} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {cost.date}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                            ${cost.cost.toFixed(2)}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            {cost.currency}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}
