/**
 * useWorkflows Hook
 * Custom hook for workflow management
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { QUERY_KEYS, REFETCH_INTERVALS } from '../lib/constants';

export function useWorkflows() {
  const queryClient = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: QUERY_KEYS.WORKFLOWS,
    queryFn: () => apiClient.getWorkflows(),
    refetchInterval: REFETCH_INTERVALS.WORKFLOWS,
    staleTime: 10 * 1000, // 10 seconds
  });

  const terminateMutation = useMutation({
    mutationFn: (id: string) => apiClient.terminateWorkflow(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.WORKFLOWS });
    },
  });

  return {
    workflows: data?.workflows || [],
    isLoading,
    error,
    refetch,
    terminateWorkflow: terminateMutation.mutateAsync,
    isTerminating: terminateMutation.isPending,
    terminateError: terminateMutation.error,
  };
}

export function useWorkflowMetrics() {
  return useQuery({
    queryKey: QUERY_KEYS.WORKFLOW_METRICS,
    queryFn: () => apiClient.getWorkflowMetrics(),
    refetchInterval: REFETCH_INTERVALS.WORKFLOWS,
    staleTime: 10 * 1000,
  });
}
