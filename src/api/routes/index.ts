/**
 * API Routes Index
 * Main router for all API endpoints
 */

import { Router } from 'express';
import authRoutes from './auth.routes';
// Import other route modules as they are created
// import projectRoutes from './project.routes';
// import taskRoutes from './task.routes';
// import agentRoutes from './agent.routes';

const router = Router();

// Mount route modules
router.use('/auth', authRoutes);
// router.use('/projects', projectRoutes);
// router.use('/tasks', taskRoutes);
// router.use('/agents', agentRoutes);

export default router;
