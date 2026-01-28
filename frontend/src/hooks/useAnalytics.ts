/**
 * useAnalytics Hook
 * Custom hook for analytics data
 */

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { QUERY_KEYS, REFETCH_INTERVALS } from '../lib/constants';

export function useAnalyticsDashboard(params?: Record<string, any>) {
  return useQuery({
    queryKey: [...QUERY_KEYS.ANALYTICS_DASHBOARD, params],
    queryFn: () => apiClient.getAnalyticsDashboard(params),
    refetchInterval: REFETCH_INTERVALS.ANALYTICS || 30000,
    staleTime: 10 * 1000, // 10 seconds
  });
}

export function useAnalyticsAgents(params?: Record<string, any>) {
  return useQuery({
    queryKey: [...QUERY_KEYS.ANALYTICS_AGENTS, params],
    queryFn: () => apiClient.getAnalyticsAgents(params),
    refetchInterval: REFETCH_INTERVALS.ANALYTICS || 30000,
    staleTime: 10 * 1000,
  });
}

export function useAnalyticsAgent(agentId: string, params?: Record<string, any>) {
  return useQuery({
    queryKey: [...QUERY_KEYS.ANALYTICS_AGENT, agentId, params],
    queryFn: () => apiClient.getAnalyticsAgent(agentId, params),
    refetchInterval: REFETCH_INTERVALS.ANALYTICS || 30000,
    staleTime: 10 * 1000,
    enabled: !!agentId,
  });
}

export function useAnalyticsTaskTrends(params?: Record<string, any>) {
  return useQuery({
    queryKey: [...QUERY_KEYS.ANALYTICS_TASK_TRENDS, params],
    queryFn: () => apiClient.getAnalyticsTaskTrends(params),
    refetchInterval: REFETCH_INTERVALS.ANALYTICS || 30000,
    staleTime: 10 * 1000,
  });
}

export function useAnalyticsTask(taskId: string, params?: Record<string, any>) {
  return useQuery({
    queryKey: [...QUERY_KEYS.ANALYTICS_TASK, taskId, params],
    queryFn: () => apiClient.getAnalyticsTask(taskId, params),
    refetchInterval: REFETCH_INTERVALS.ANALYTICS || 30000,
    staleTime: 10 * 1000,
    enabled: !!taskId,
  });
}

export function useAnalyticsCosts(params?: Record<string, any>) {
  return useQuery({
    queryKey: [...QUERY_KEYS.ANALYTICS_COSTS, params],
    queryFn: () => apiClient.getAnalyticsCosts(params),
    refetchInterval: REFETCH_INTERVALS.ANALYTICS || 30000,
    staleTime: 10 * 1000,
  });
}

export function useAnalyticsCostTrends(params?: Record<string, any>) {
  return useQuery({
    queryKey: [...QUERY_KEYS.ANALYTICS_COST_TRENDS, params],
    queryFn: () => apiClient.getAnalyticsCostTrends(params),
    refetchInterval: REFETCH_INTERVALS.ANALYTICS || 30000,
    staleTime: 10 * 1000,
  });
}

export function useAnalyticsEfficiency(params?: Record<string, any>) {
  return useQuery({
    queryKey: [...QUERY_KEYS.ANALYTICS_EFFICIENCY, params],
    queryFn: () => apiClient.getAnalyticsEfficiency(params),
    refetchInterval: REFETCH_INTERVALS.ANALYTICS || 30000,
    staleTime: 10 * 1000,
  });
}

export function useAnalyticsReport(params?: Record<string, any>) {
  return useQuery({
    queryKey: [...QUERY_KEYS.ANALYTICS_REPORT, params],
    queryFn: () => apiClient.getAnalyticsReport(params),
    refetchInterval: REFETCH_INTERVALS.ANALYTICS || 30000,
    staleTime: 10 * 1000,
  });
}
