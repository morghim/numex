/**
 * API Client
 * Handles all API communication
 */

import axios, { AxiosInstance, AxiosError } from 'axios';

// Use relative URL since API is on the same server
const API_BASE_URL = (import.meta as any).env?.VITE_API_URL || '/api';

class APIClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      withCredentials: true, // Include cookies
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Request interceptor
    this.client.interceptors.request.use(
      (config) => {
        // Add auth token if available
        const token = localStorage.getItem('accessToken');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor
    this.client.interceptors.response.use(
      (response) => response,
      async (error: AxiosError) => {
        if (error.response?.status === 401) {
          // Try to refresh token
          try {
            const refreshResponse = await axios.post(
              `${API_BASE_URL}/auth/refresh`,
              {},
              { withCredentials: true }
            );

            if (refreshResponse.data.accessToken) {
              localStorage.setItem('accessToken', refreshResponse.data.accessToken);
              // Retry original request
              if (error.config) {
                error.config.headers.Authorization = `Bearer ${refreshResponse.data.accessToken}`;
                return this.client.request(error.config);
              }
            }
          } catch (refreshError) {
            // Refresh failed, redirect to login
            localStorage.removeItem('accessToken');
            window.location.href = '/login';
            return Promise.reject(refreshError);
          }
        }

        return Promise.reject(error);
      }
    );
  }

  // Auth endpoints
  async login(username: string, password: string) {
    const response = await this.client.post('/auth/login', { username, password });
    if (response.data.tokens?.accessToken) {
      localStorage.setItem('accessToken', response.data.tokens.accessToken);
    }
    return response.data;
  }

  async logout() {
    const response = await this.client.post('/auth/logout');
    localStorage.removeItem('accessToken');
    return response.data;
  }

  async getCurrentUser() {
    const response = await this.client.get('/auth/me');
    return response.data;
  }

  // Projects endpoints
  async getProjects(params?: any) {
    const response = await this.client.get('/projects', { params });
    return response.data;
  }

  async getProject(id: string) {
    const response = await this.client.get(`/projects/${id}`);
    return response.data;
  }

  // Tasks endpoints
  async getTasks(params?: any) {
    const response = await this.client.get('/tasks', { params });
    return response.data;
  }

  async getTask(id: string) {
    const response = await this.client.get(`/tasks/${id}`);
    return response.data;
  }

  async createProject(data: any) {
    const response = await this.client.post('/projects', data);
    return response.data;
  }

  async updateProject(id: string, data: any) {
    const response = await this.client.put(`/projects/${id}`, data);
    return response.data;
  }

  async deleteProject(id: string) {
    const response = await this.client.delete(`/projects/${id}`);
    return response.data;
  }

  // Agents endpoints
  async getAgents(params?: any) {
    const response = await this.client.get('/agents', { params });
    return response.data;
  }

  async getAgent(id: string) {
    const response = await this.client.get(`/agents/${id}`);
    return response.data;
  }

  async getAgentMetrics() {
    const response = await this.client.get('/agents/metrics/summary');
    return response.data;
  }

  async stopAgent(id: string) {
    const response = await this.client.post(`/agents/${id}/stop`);
    return response.data;
  }

  // Workflows endpoints
  async getWorkflows(params?: any) {
    const response = await this.client.get('/workflows', { params });
    return response.data;
  }

  async getWorkflow(id: string) {
    const response = await this.client.get(`/workflows/${id}`);
    return response.data;
  }

  async getWorkflowMetrics() {
    const response = await this.client.get('/workflows/metrics/summary');
    return response.data;
  }

  async terminateWorkflow(id: string) {
    const response = await this.client.post(`/workflows/${id}/terminate`);
    return response.data;
  }

  // Settings endpoints
  async getSettings() {
    const response = await this.client.get('/settings');
    return response.data;
  }

  async updateSettings(data: any) {
    const response = await this.client.put('/settings', data);
    return response.data;
  }

  async getHealth() {
    const response = await this.client.get('/settings/health');
    return response.data;
  }
}

export const api = new APIClient();
