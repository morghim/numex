/**
 * useProjects Hook
 * Custom hook for project management
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { QUERY_KEYS } from '../lib/constants';
import type { CreateProjectRequest } from '../types/api';

export function useProjects() {
  const queryClient = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: QUERY_KEYS.PROJECTS,
    queryFn: () => apiClient.getProjects(),
    staleTime: 30 * 1000, // 30 seconds
  });

  const createMutation = useMutation({
    mutationFn: (data: CreateProjectRequest) => apiClient.createProject(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.PROJECTS });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id, workspacePath }: { id: string; workspacePath?: string }) =>
      apiClient.deleteProject(id, workspacePath),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.PROJECTS });
    },
  });

  return {
    projects: data?.projects || [],
    isLoading,
    error,
    refetch,
    createProject: createMutation.mutateAsync,
    deleteProject: deleteMutation.mutateAsync,
    isCreating: createMutation.isPending,
    isDeleting: deleteMutation.isPending,
    createError: createMutation.error,
    deleteError: deleteMutation.error,
  };
}

export function useProject(id: string, workspacePath?: string) {
  return useQuery({
    queryKey: QUERY_KEYS.PROJECT(id),
    queryFn: () => apiClient.getProject(id, workspacePath),
    enabled: !!id,
    staleTime: 30 * 1000,
  });
}
