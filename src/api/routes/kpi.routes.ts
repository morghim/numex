import { Router, Response } from 'express';
import { authenticate, AuthenticatedRequest } from '../../middleware/auth.middleware.js';
import { kpiDashboardService } from '../../services/kpi-dashboard.service.js';
import { config } from '../../config/index.js';

const router = Router();

router.get('/dashboard', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const workspacePath = (req.query.workspacePath as string) || config.workspacePath;
    const days = Number(req.query.days || 30);
    const projectId = (req.query.projectId as string) || undefined;
    const data = await kpiDashboardService.getDashboard(workspacePath, Number.isFinite(days) ? days : 30, projectId);
    res.json({ success: true, data });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.post('/snapshot', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const workspacePath = (req.body.workspacePath as string) || config.workspacePath;
    const days = Number(req.body.days || 30);
    const projectId = (req.body.projectId as string) || undefined;
    await kpiDashboardService.snapshot(workspacePath, Number.isFinite(days) ? days : 30, projectId);
    res.json({ success: true, message: 'KPI snapshot saved' });
  } catch (error: unknown) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

export default router;
