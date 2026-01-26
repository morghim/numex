/**
 * useAuth Hook
 * Custom hook for authentication
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../lib/api-client';
import { QUERY_KEYS, ROUTES } from '../lib/constants';
import { useAuthStore } from '../store/auth.store';
import type { LoginRequest } from '../types/api';

export function useAuth() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { setUser, clearUser } = useAuthStore();

  // Get current user
  const { data: userData, isLoading } = useQuery({
    queryKey: QUERY_KEYS.USER,
    queryFn: () => apiClient.getCurrentUser(),
    retry: false,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  // Login mutation
  const loginMutation = useMutation({
    mutationFn: (data: LoginRequest) => apiClient.login(data),
    onSuccess: (data) => {
      setUser(data.user);
      queryClient.setQueryData(QUERY_KEYS.USER, { user: data.user });
      navigate(ROUTES.DASHBOARD);
    },
  });

  // Logout mutation
  const logoutMutation = useMutation({
    mutationFn: () => apiClient.logout(),
    onSuccess: () => {
      clearUser();
      queryClient.clear();
      navigate(ROUTES.LOGIN);
    },
  });

  return {
    user: userData?.user,
    isLoading,
    isAuthenticated: !!userData?.user,
    login: loginMutation.mutateAsync,
    logout: logoutMutation.mutateAsync,
    isLoggingIn: loginMutation.isPending,
    isLoggingOut: logoutMutation.isPending,
    loginError: loginMutation.error,
  };
}
