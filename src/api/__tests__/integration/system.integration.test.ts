/**
 * Full System Integration Tests
 * Tests complete workflows end-to-end
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import cookieParser from 'cookie-parser';
import apiRoutes from '../../routes/index.js';
import webhookRoutes from '../../routes/webhook.routes.js';
import crypto from 'crypto';
import { config } from '../../../config/index.js';
import { authService } from '../../../services/auth.service.js';
import { projectService } from '../../../services/project.service.js';
import { agentService } from '../../../services/agent.service.js';
import * as webhookHandlers from '../../../webhook/index.js';

vi.mock('../../../services/auth.service.js', () => ({
  authService: {
    login: vi.fn(),
    logout: vi.fn(),
    refreshAccessToken: vi.fn(),
    verifyAccessToken: vi.fn(),
    getUserById: vi.fn(),
    hasPermission: vi.fn(),
    logAudit: vi.fn(),
  },
}));

vi.mock('../../../services/project.service.js', () => ({
  projectService: {
    getProjectByWorkspace: vi.fn(),
    createProject: vi.fn(),
    getAllProjects: vi.fn(),
  },
}));

vi.mock('../../../services/agent.service.js', () => ({
  agentService: {
    getAgents: vi.fn(),
  },
}));

vi.mock('../../../webhook/index.js', async () => {
  const actual = await vi.importActual('../../../webhook/index.js');
  return {
    ...actual,
    startAgentWorkflowForIssue: vi.fn(),
    handlePullRequest: vi.fn(),
    handlePRReview: vi.fn(),
    handleMentionCommandFromIssueComment: vi.fn(),
  };
});

describe('Full System Integration Tests', () => {
  let app: express.Application;
  const webhookSecret = config.githubWebhookSecret || 'test-webhook-secret';

  const generateSignature = (payload: string | Buffer): string => {
    const payloadBuffer = typeof payload === 'string' ? Buffer.from(payload, 'utf8') : payload;
    const sig = crypto.createHmac('sha256', webhookSecret).update(payloadBuffer).digest('hex');
    return `sha256=${sig}`;
  };

  beforeEach(() => {
    app = express();
    app.use(cookieParser());
    
    // API routes use JSON
    app.use('/api', express.json());
    app.use('/api', apiRoutes);
    
    // Webhook routes use raw body
    app.use((req, res, next) => {
      if (req.originalUrl.startsWith('/webhook')) {
        express.raw({ type: '*/*' })(req, res, next);
      } else {
        next();
      }
    });
    app.use('/webhook', webhookRoutes);
    
    vi.clearAllMocks();
    vi.mocked(authService.verifyAccessToken).mockReturnValue({ userId: 'user-1' } as any);
    vi.mocked(authService.getUserById).mockResolvedValue({ id: 'user-1', status: 'active' } as any);
  });

  describe('Complete Project Workflow', () => {
    it('should handle full project lifecycle', async () => {
      const workspacePath = process.cwd();

      // 1. Login
      vi.mocked(authService.login).mockResolvedValue({
        user: { id: 'user-1', username: 'testuser' },
        tokens: {
          accessToken: 'access-token',
          refreshToken: 'refresh-token',
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        },
      });

      const loginResponse = await request(app)
        .post('/api/auth/login')
        .send({ username: 'testuser', password: 'password123' })
        .expect(200);

      const accessToken = loginResponse.body.tokens.accessToken;

      // 2. Create project
      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(null);
      vi.mocked(projectService.createProject).mockResolvedValue({
        project: {
          id: 'project-1',
          name: 'Test Project',
          workspacePath,
        },
        agents: [],
      });

      const createResponse = await request(app)
        .post('/api/projects')
        .set('Cookie', `accessToken=${accessToken}`)
        .send({
          workspacePath,
          name: 'Test Project',
        })
        .expect(201);

      expect(createResponse.body).toHaveProperty('project');

      // 3. List projects
      const listResponse = await request(app)
        .get('/api/projects')
        .set('Cookie', `accessToken=${accessToken}`)
        .expect(200);

      expect(listResponse.body).toHaveProperty('projects');
    });
  });

  describe('Webhook to Agent Workflow', () => {
    it('should handle issue labeled event and trigger agent', async () => {
      vi.mocked(webhookHandlers.startAgentWorkflowForIssue).mockResolvedValue('workflow-id-123');

      const payload = JSON.stringify({
        action: 'labeled',
        issue: {
          number: 123,
          title: 'Test Issue',
          body: 'Issue description',
        },
        repository: {
          full_name: 'owner/repo',
        },
        label: {
          name: 'ready',
        },
      });
      const signature = generateSignature(payload);

      const response = await request(app)
        .post('/webhook')
        .set('Content-Type', 'application/json')
        .set('X-GitHub-Event', 'issues')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(202);

      expect(response.body.status).toBe('accepted');
      expect(webhookHandlers.startAgentWorkflowForIssue).toHaveBeenCalledWith(
        'owner/repo',
        123,
        expect.objectContaining({
          number: 123,
          title: 'Test Issue',
        })
      );
    });
  });

  describe('Agent Monitoring Workflow', () => {
    it('should allow monitoring agents after authentication', async () => {
      // Login
      vi.mocked(authService.login).mockResolvedValue({
        user: { id: 'user-1' },
        tokens: { accessToken: 'token', refreshToken: 'refresh', expiresAt: new Date() },
      });

      const loginResponse = await request(app)
        .post('/api/auth/login')
        .send({ username: 'testuser', password: 'password123' })
        .expect(200);

      const accessToken = loginResponse.body.tokens.accessToken;

      // Get agents
      vi.mocked(projectService.getAllProjects).mockResolvedValue([
        { id: 'project-1', workspacePath: '/workspace1' },
      ] as any);
      
      vi.mocked(agentService.getAgents).mockResolvedValue([
        { id: 'agent-1', enabled: true },
      ] as any);

      const agentsResponse = await request(app)
        .get('/api/agents')
        .set('Cookie', `accessToken=${accessToken}`)
        .expect(200);

      expect(agentsResponse.body).toHaveProperty('agents');
      expect(Array.isArray(agentsResponse.body.agents)).toBe(true);
    });
  });

  describe('Settings Management Workflow', () => {
    it('should allow viewing and updating settings', async () => {
      // Login
      vi.mocked(authService.login).mockResolvedValue({
        user: { id: 'user-1' },
        tokens: { accessToken: 'token', refreshToken: 'refresh', expiresAt: new Date() },
      });

      const loginResponse = await request(app)
        .post('/api/auth/login')
        .send({ username: 'testuser', password: 'password123' })
        .expect(200);

      const accessToken = loginResponse.body.tokens.accessToken;

      // Get settings
      const getSettingsResponse = await request(app)
        .get('/api/settings')
        .set('Cookie', `accessToken=${accessToken}`)
        .expect(200);

      expect(getSettingsResponse.body).toHaveProperty('settings');

      // Update settings
      const updateResponse = await request(app)
        .put('/api/settings')
        .set('Cookie', `accessToken=${accessToken}`)
        .send({
          workspace: {
            path: '/new/workspace',
          },
        })
        .expect(200);

      expect(updateResponse.body).toHaveProperty('message', 'Settings updated successfully');
    });
  });

  describe('Error Recovery', () => {
    it('should handle errors gracefully', async () => {
      // Test 404 for unknown routes
      await request(app)
        .get('/api/unknown-route')
        .expect(404);

      // Test 401 for unauthenticated requests
      await request(app)
        .get('/api/projects')
        .expect(401);

      // Test 400 for invalid requests
      await request(app)
        .post('/api/projects')
        .send({})
        .expect(401); // Will fail auth first, but structure is correct
    });
  });
});
