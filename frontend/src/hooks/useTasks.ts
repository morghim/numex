/**
 * useTasks Hook
 * Custom hook for task management with WebSocket real-time updates
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useCallback } from 'react';
import { apiClient } from '../lib/api-client';
import { QUERY_KEYS } from '../lib/constants';
import { useWebSocket } from './useWebSocket';
import type {
  Task,
  TaskUpdateEvent,
  TasksResponse,
  TaskResponse,
  CreateTaskRequest,
  UpdateTaskRequest,
} from '../types/api';

interface UseTasksOptions {
  workspacePath: string;
  state?: string;
  projectId?: string;
  enabled?: boolean;
}

/**
 * Hook to get tasks for a project
 */
export function useTasks(options: UseTasksOptions) {
  const { workspacePath, state, projectId, enabled = true } = options;
  const queryClient = useQueryClient();

  // Query for tasks
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [...QUERY_KEYS.TASKS, workspacePath, state, projectId],
    queryFn: () => apiClient.getTasks(workspacePath, state, projectId),
    enabled: enabled && !!workspacePath,
    staleTime: 5 * 1000, // 5 seconds
  });

  // WebSocket connection for real-time updates
  const { status: wsStatus, subscribe, unsubscribe } = useWebSocket({
    projectId,
    workspacePath,
    autoConnect: enabled && !!workspacePath,
    onMessage: useCallback(
      (message) => {
        if (message.type === 'task.update' && message.event) {
          const event: TaskUpdateEvent = message.event;

          // Update the query cache with the new task data
          queryClient.setQueryData<TasksResponse>(
            [...QUERY_KEYS.TASKS, workspacePath, state, projectId],
            (oldData) => {
              if (!oldData) return oldData;

              const tasks = [...oldData.tasks];

              switch (event.type) {
                case 'task.created':
                  // Add new task if not already present
                  if (!tasks.find((t) => t.id === event.task.id)) {
                    tasks.push(event.task);
                  }
                  break;

                case 'task.updated':
                case 'task.state-changed':
                  // Update existing task
                  const index = tasks.findIndex((t) => t.id === event.task.id);
                  if (index >= 0) {
                    tasks[index] = event.task;
                  } else {
                    // Task not in list, add it
                    tasks.push(event.task);
                  }
                  break;

                case 'task.deleted':
                  // Remove deleted task
                  return {
                    tasks: tasks.filter((t) => t.id !== event.task.id),
                  };
              }

              return { tasks };
            }
          );

          // Also invalidate individual task query if it exists
          queryClient.invalidateQueries({
            queryKey: [...QUERY_KEYS.TASK(event.task.id), workspacePath],
          });
        }
      },
      [queryClient, workspacePath, state, projectId]
    ),
  });

  // Subscribe/unsubscribe when options change
  useEffect(() => {
    if (enabled && workspacePath && wsStatus === 'connected') {
      subscribe(projectId, workspacePath);
      return () => {
        unsubscribe();
      };
    }
  }, [enabled, workspacePath, projectId, wsStatus, subscribe, unsubscribe]);

  // Mutations
  const createMutation = useMutation({
    mutationFn: (data: CreateTaskRequest) => apiClient.createTask(data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [...QUERY_KEYS.TASKS, workspacePath],
      });
    },
  });

  const updateStateMutation = useMutation({
    mutationFn: ({ id, state }: { id: string; state: string }) =>
      apiClient.updateTaskState(id, workspacePath, { state }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [...QUERY_KEYS.TASKS, workspacePath],
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateTaskRequest }) =>
      apiClient.updateTask(id, workspacePath, data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [...QUERY_KEYS.TASKS, workspacePath],
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiClient.deleteTask(id, workspacePath),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [...QUERY_KEYS.TASKS, workspacePath],
      });
    },
  });

  return {
    tasks: data?.tasks || [],
    isLoading,
    error,
    refetch,
    wsStatus,
    createTask: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    createError: createMutation.error,
    updateTaskState: updateStateMutation.mutateAsync,
    isUpdatingState: updateStateMutation.isPending,
    updateStateError: updateStateMutation.error,
    updateTask: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    updateError: updateMutation.error,
    deleteTask: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
    deleteError: deleteMutation.error,
  };
}

/**
 * Hook to get a single task by ID
 */
export function useTask(id: string, workspacePath: string, enabled = true) {
  const queryClient = useQueryClient();

  // Query for single task
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [...QUERY_KEYS.TASK(id), workspacePath],
    queryFn: () => apiClient.getTask(id, workspacePath),
    enabled: enabled && !!id && !!workspacePath,
    staleTime: 5 * 1000, // 5 seconds
  });

  // WebSocket connection for real-time updates
  const { status: wsStatus } = useWebSocket({
    workspacePath,
    autoConnect: enabled && !!id && !!workspacePath,
    onMessage: useCallback(
      (message) => {
        if (message.type === 'task.update' && message.event) {
          const event: TaskUpdateEvent = message.event;

          // Only update if this is the task we're watching
          if (event.task.id === id) {
            queryClient.setQueryData<TaskResponse>(
              [...QUERY_KEYS.TASK(id), workspacePath],
              { task: event.task }
            );
          }
        }
      },
      [queryClient, id, workspacePath]
    ),
  });

  // Mutations
  const updateStateMutation = useMutation({
    mutationFn: (state: string) => apiClient.updateTaskState(id, workspacePath, { state }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [...QUERY_KEYS.TASK(id), workspacePath],
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (data: UpdateTaskRequest) => apiClient.updateTask(id, workspacePath, data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [...QUERY_KEYS.TASK(id), workspacePath],
      });
    },
  });

  return {
    task: data?.task,
    isLoading,
    error,
    refetch,
    wsStatus,
    updateTaskState: updateStateMutation.mutateAsync,
    isUpdatingState: updateStateMutation.isPending,
    updateStateError: updateStateMutation.error,
    updateTask: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    updateError: updateMutation.error,
  };
}