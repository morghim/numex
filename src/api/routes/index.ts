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
import cursurRoutes from './cursur.routes.js';
import learningRoutes from './learning.routes.js';
import kpiRoutes from './kpi.routes.js';

const router = Router();

// Mount route modules
router.use('/auth', authRoutes);
router.use('/projects', projectRoutes);
router.use('/agents', agentRoutes);
router.use('/workflows', workflowRoutes);
router.use('/settings', settingsRoutes);
router.use('/backlog', backlogRoutes);
router.use('/cursur', cursurRoutes);
router.use('/learning', learningRoutes);
router.use('/kpi', kpiRoutes);

export default router;
