/**
 * useAgents Hook
 * Custom hook for agent management
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { QUERY_KEYS, REFETCH_INTERVALS } from '../lib/constants';

export function useAgents() {
  const queryClient = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: QUERY_KEYS.AGENTS,
    queryFn: () => apiClient.getAgents(),
    refetchInterval: REFETCH_INTERVALS.AGENTS,
    staleTime: 5 * 1000, // 5 seconds
  });

  const stopMutation = useMutation({
    mutationFn: (id: string) => apiClient.stopAgent(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.AGENTS });
    },
  });

  return {
    agents: data?.agents || [],
    isLoading,
    error,
    refetch,
    stopAgent: stopMutation.mutateAsync,
    isStopping: stopMutation.isPending,
    stopError: stopMutation.error,
  };
}

export function useAgentMetrics() {
  return useQuery({
    queryKey: QUERY_KEYS.AGENT_METRICS,
    queryFn: () => apiClient.getAgentMetrics(),
    refetchInterval: REFETCH_INTERVALS.AGENTS,
    staleTime: 5 * 1000,
  });
}
