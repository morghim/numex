/**
 * API Client
 * Improved API client with proper error handling and TypeScript types
 */

import axios, { AxiosInstance, AxiosError, AxiosRequestConfig } from 'axios';
import type {
  LoginRequest,
  LoginResponse,
  RefreshTokenResponse,
  User,
  ProjectsResponse,
  ProjectResponse,
  CreateProjectRequest,
  AgentsResponse,
  AgentResponse,
  AgentMetricsResponse,
  WorkflowsResponse,
  WorkflowResponse,
  WorkflowMetricsResponse,
  TasksResponse,
  TaskResponse,
  CreateTaskRequest,
  UpdateTaskStateRequest,
  UpdateTaskRequest,
  SettingsResponse,
  HealthResponse,
  ApiError,
} from '../types/api';
import { API_BASE_URL } from './constants';
import { getErrorMessage } from './utils';

class APIClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      withCredentials: true,
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: 30000, // 30 seconds
    });

    this.setupInterceptors();
  }

  private setupInterceptors() {
    // Request interceptor
    this.client.interceptors.request.use(
      (config) => {
        // Add auth token from localStorage if available (fallback)
        const token = localStorage.getItem('accessToken');
        if (token && !config.headers.Authorization) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor
    this.client.interceptors.response.use(
      (response) => response,
      async (error: AxiosError<ApiError>) => {
        const originalRequest = error.config as AxiosRequestConfig & { _retry?: boolean };

        // Handle 401 Unauthorized
        if (error.response?.status === 401 && !originalRequest._retry) {
          originalRequest._retry = true;

          try {
            // Try to refresh token
            const refreshResponse = await axios.post<RefreshTokenResponse>(
              `${API_BASE_URL}/auth/refresh`,
              {},
              { withCredentials: true }
            );

            if (refreshResponse.data.accessToken) {
              localStorage.setItem('accessToken', refreshResponse.data.accessToken);
              
              // Retry original request
              if (originalRequest.headers) {
                originalRequest.headers.Authorization = `Bearer ${refreshResponse.data.accessToken}`;
              }
              return this.client.request(originalRequest);
            }
          } catch (refreshError) {
            // Refresh failed, clear auth and redirect
            localStorage.removeItem('accessToken');
            if (window.location.pathname !== '/login') {
              window.location.href = '/login';
            }
            return Promise.reject(refreshError);
          }
        }

        // Format error message
        const errorMessage = getErrorMessage(error);
        const apiError: ApiError = {
          error: errorMessage,
          message: error.response?.data?.message,
          code: error.response?.data?.code,
          details: error.response?.data?.details,
        };

        return Promise.reject(apiError);
      }
    );
  }

  // Auth endpoints
  async login(data: LoginRequest): Promise<LoginResponse> {
    const response = await this.client.post<LoginResponse>('/auth/login', data);
    if (response.data.tokens?.accessToken) {
      localStorage.setItem('accessToken', response.data.tokens.accessToken);
    }
    return response.data;
  }

  async logout(): Promise<void> {
    await this.client.post('/auth/logout');
    localStorage.removeItem('accessToken');
  }

  async getCurrentUser(): Promise<{ user: User }> {
    const response = await this.client.get<{ user: User }>('/auth/me');
    return response.data;
  }

  async refreshToken(): Promise<RefreshTokenResponse> {
    const response = await this.client.post<RefreshTokenResponse>('/auth/refresh', {});
    if (response.data.accessToken) {
      localStorage.setItem('accessToken', response.data.accessToken);
    }
    return response.data;
  }

  // Project endpoints
  async getProjects(params?: Record<string, any>): Promise<ProjectsResponse> {
    const response = await this.client.get<ProjectsResponse>('/projects', { params });
    return response.data;
  }

  async getProject(id: string, workspacePath?: string): Promise<ProjectResponse> {
    const response = await this.client.get<ProjectResponse>(`/projects/${id}`, {
      params: workspacePath ? { workspacePath } : undefined,
    });
    return response.data;
  }

  async createProject(data: CreateProjectRequest): Promise<ProjectResponse> {
    const response = await this.client.post<ProjectResponse>('/projects', data);
    return response.data;
  }

  async deleteProject(id: string, workspacePath?: string): Promise<void> {
    await this.client.delete(`/projects/${id}`, {
      params: workspacePath ? { workspacePath } : undefined,
    });
  }

  // Agent endpoints
  async getAgents(params?: Record<string, any>): Promise<AgentsResponse> {
    const response = await this.client.get<AgentsResponse>('/agents', { params });
    return response.data;
  }

  async getAgent(id: string, workspacePath?: string): Promise<AgentResponse> {
    const response = await this.client.get<AgentResponse>(`/agents/${id}`, {
      params: workspacePath ? { workspacePath } : undefined,
    });
    return response.data;
  }

  async getAgentMetrics(): Promise<AgentMetricsResponse> {
    const response = await this.client.get<AgentMetricsResponse>('/agents/metrics/summary');
    return response.data;
  }

  async stopAgent(id: string): Promise<void> {
    await this.client.post(`/agents/${id}/stop`);
  }

  // Workflow endpoints
  async getWorkflows(params?: Record<string, any>): Promise<WorkflowsResponse> {
    const response = await this.client.get<WorkflowsResponse>('/workflows', { params });
    return response.data;
  }

  async getWorkflow(id: string): Promise<WorkflowResponse> {
    const response = await this.client.get<WorkflowResponse>(`/workflows/${id}`);
    return response.data;
  }

  async getWorkflowMetrics(): Promise<WorkflowMetricsResponse> {
    const response = await this.client.get<WorkflowMetricsResponse>('/workflows/metrics/summary');
    return response.data;
  }

  async terminateWorkflow(id: string): Promise<void> {
    await this.client.post(`/workflows/${id}/terminate`);
  }

  // Task endpoints
  async getTasks(workspacePath: string, state?: string, projectId?: string): Promise<TasksResponse> {
    const response = await this.client.get<TasksResponse>('/tasks', {
      params: {
        workspacePath,
        ...(state && { state }),
        ...(projectId && { projectId }),
      },
    });
    return response.data;
  }

  async getTask(id: string, workspacePath: string): Promise<TaskResponse> {
    const response = await this.client.get<TaskResponse>(`/tasks/${id}`, {
      params: { workspacePath },
    });
    return response.data;
  }

  async createTask(data: CreateTaskRequest): Promise<TaskResponse> {
    const response = await this.client.post<TaskResponse>('/tasks', data);
    return response.data;
  }

  async updateTaskState(id: string, workspacePath: string, data: UpdateTaskStateRequest): Promise<TaskResponse> {
    const response = await this.client.patch<TaskResponse>(`/tasks/${id}/state`, data, {
      params: { workspacePath },
    });
    return response.data;
  }

  async updateTask(id: string, workspacePath: string, data: UpdateTaskRequest): Promise<TaskResponse> {
    const response = await this.client.patch<TaskResponse>(`/tasks/${id}`, data, {
      params: { workspacePath },
    });
    return response.data;
  }

  async deleteTask(id: string, workspacePath: string): Promise<void> {
    await this.client.delete(`/tasks/${id}`, {
      params: { workspacePath },
    });
  }

  // Settings endpoints
  async getSettings(): Promise<SettingsResponse> {
    const response = await this.client.get<SettingsResponse>('/settings');
    return response.data;
  }

  async updateSettings(data: Record<string, any>): Promise<SettingsResponse> {
    const response = await this.client.put<SettingsResponse>('/settings', data);
    return response.data;
  }

  async getHealth(): Promise<HealthResponse> {
    const response = await this.client.get<HealthResponse>('/settings/health');
    return response.data;
  }
}

export const apiClient = new APIClient();
