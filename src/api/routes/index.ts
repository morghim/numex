/**
 * API Routes Index
 * Main router for all API endpoints
 */

import { Router } from 'express';
import authRoutes from './auth.routes.js';
import projectRoutes from './project.routes.js';
import backlogRoutes from './backlog.routes.js';
import agentRoutes from './agent.routes.js';
import workflowRoutes from './workflow.routes.js';
import settingsRoutes from './settings.routes.js';
import analyticsRoutes from './analytics.routes.js';

const router = Router();

// Mount route modules
router.use('/auth', authRoutes);
router.use('/projects', projectRoutes);
router.use('/agents', agentRoutes);
router.use('/workflows', workflowRoutes);
router.use('/settings', settingsRoutes);
router.use('/backlog', backlogRoutes);
router.use('/analytics', analyticsRoutes);

export default router;
