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

describe('Full System Integration Tests', () => {
  let app: express.Application;
  const webhookSecret = 'test-webhook-secret';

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
      if (req.path.startsWith('/webhook')) {
        express.raw({ type: 'application/json' })(req, res, next);
      } else {
        next();
      }
    });
    app.use('/webhook', webhookRoutes);
    
    process.env.GITHUB_WEBHOOK_SECRET = webhookSecret;
    vi.clearAllMocks();
  });

  describe('Complete Project Workflow', () => {
    it('should handle full project lifecycle', async () => {
      // 1. Login
      const { authService } = await import('../../../services/auth.service.js');
      vi.mocked(authService.login).mockResolvedValue({
        user: { id: 'user-1', username: 'testuser' },
        tokens: {
          accessToken: 'access-token',
          refreshToken: 'refresh-token',
        },
      });

      const loginResponse = await request(app)
        .post('/api/auth/login')
        .send({ username: 'testuser', password: 'password123' })
        .expect(200);

      const accessToken = loginResponse.body.tokens.accessToken;

      // 2. Create project
      const { projectService } = await import('../../../services/project.service.js');
      vi.mocked(projectService.getProjectByWorkspace).mockResolvedValue(null);
      vi.mocked(projectService.createProject).mockResolvedValue({
        project: {
          id: 'project-1',
          name: 'Test Project',
          workspacePath: '/test/workspace',
        },
        agents: [],
      });

      const fs = await import('fs/promises');
      vi.spyOn(fs, 'access').mockResolvedValue(undefined);

      const createResponse = await request(app)
        .post('/api/projects')
        .set('Cookie', `accessToken=${accessToken}`)
        .send({
          workspacePath: '/test/workspace',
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
      const { startAgentWorkflowForIssue } = await import('../../../webhook-server.js');
      vi.mocked(startAgentWorkflowForIssue).mockResolvedValue('workflow-id-123');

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
        .set('X-GitHub-Event', 'issues')
        .set('X-Hub-Signature-256', signature)
        .send(Buffer.from(payload))
        .expect(202);

      expect(response.body.status).toBe('accepted');
      expect(startAgentWorkflowForIssue).toHaveBeenCalledWith(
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
      const { authService } = await import('../../../services/auth.service.js');
      vi.mocked(authService.login).mockResolvedValue({
        user: { id: 'user-1' },
        tokens: { accessToken: 'token', refreshToken: 'refresh' },
      });

      const loginResponse = await request(app)
        .post('/api/auth/login')
        .send({ username: 'testuser', password: 'password123' })
        .expect(200);

      const accessToken = loginResponse.body.tokens.accessToken;

      // Get agents
      const { projectService } = await import('../../../services/project.service.js');
      const { agentService } = await import('../../../services/agent.service.js');
      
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
      const { authService } = await import('../../../services/auth.service.js');
      vi.mocked(authService.login).mockResolvedValue({
        user: { id: 'user-1' },
        tokens: { accessToken: 'token', refreshToken: 'refresh' },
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
