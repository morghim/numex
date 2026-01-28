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
  SettingsResponse,
  HealthResponse,
  ApiError,
  AnalyticsDashboardResponse,
  AnalyticsAgentsResponse,
  AnalyticsAgentResponse,
  AnalyticsTaskTrendsResponse,
  AnalyticsTaskResponse,
  AnalyticsCostsResponse,
  AnalyticsCostTrendsResponse,
  AnalyticsEfficiencyResponse,
  AnalyticsReportResponse,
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

  // Analytics endpoints
  async getAnalyticsDashboard(params?: Record<string, any>): Promise<AnalyticsDashboardResponse> {
    const response = await this.client.get<AnalyticsDashboardResponse>('/analytics/dashboard', { params });
    return response.data;
  }

  async getAnalyticsAgents(params?: Record<string, any>): Promise<AnalyticsAgentsResponse> {
    const response = await this.client.get<AnalyticsAgentsResponse>('/analytics/agents', { params });
    return response.data;
  }

  async getAnalyticsAgent(agentId: string, params?: Record<string, any>): Promise<AnalyticsAgentResponse> {
    const response = await this.client.get<AnalyticsAgentResponse>(`/analytics/agents/${agentId}`, { params });
    return response.data;
  }

  async getAnalyticsTaskTrends(params?: Record<string, any>): Promise<AnalyticsTaskTrendsResponse> {
    const response = await this.client.get<AnalyticsTaskTrendsResponse>('/analytics/tasks/trends', { params });
    return response.data;
  }

  async getAnalyticsTask(taskId: string, params?: Record<string, any>): Promise<AnalyticsTaskResponse> {
    const response = await this.client.get<AnalyticsTaskResponse>(`/analytics/tasks/${taskId}`, { params });
    return response.data;
  }

  async getAnalyticsCosts(params?: Record<string, any>): Promise<AnalyticsCostsResponse> {
    const response = await this.client.get<AnalyticsCostsResponse>('/analytics/costs', { params });
    return response.data;
  }

  async getAnalyticsCostTrends(params?: Record<string, any>): Promise<AnalyticsCostTrendsResponse> {
    const response = await this.client.get<AnalyticsCostTrendsResponse>('/analytics/costs/trends', { params });
    return response.data;
  }

  async getAnalyticsEfficiency(params?: Record<string, any>): Promise<AnalyticsEfficiencyResponse> {
    const response = await this.client.get<AnalyticsEfficiencyResponse>('/analytics/efficiency', { params });
    return response.data;
  }

  async getAnalyticsReport(params?: Record<string, any>): Promise<AnalyticsReportResponse> {
    const response = await this.client.get<AnalyticsReportResponse>('/analytics/report', { params });
    return response.data;
  }
}

export const apiClient = new APIClient();
