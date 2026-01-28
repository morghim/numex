/**
 * Task Routes
 * Handles task CRUD operations and real-time status updates
 */

import { Router, Request, Response } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { auditLog } from '../../middleware/security.middleware.js';
import { taskService } from '../../services/task.service.js';
import { AuthenticatedRequest } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../middleware/error-handler.middleware.js';
import { validateQuery } from '../middleware/validation.middleware.js';
import { taskEventsService } from '../../services/task-events.service.js';

const router = Router();

/**
 * GET /api/tasks
 * Get tasks by project (requires workspacePath query param)
 */
router.get(
  '/',
  authenticate,
  auditLog('list_tasks'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { workspacePath, state, projectId } = req.query;

    if (!workspacePath) {
      throw new ApiError(
        'workspacePath query parameter is required',
        400,
        'WORKSPACE_PATH_REQUIRED'
      );
    }

    const tasks = await taskService.getTasksByProject(
      workspacePath as string,
      state as string | undefined
    );

    res.json({ tasks });
  })
);

/**
 * GET /api/tasks/:id
 * Get task by ID (requires workspacePath query param)
 */
router.get(
  '/:id',
  authenticate,
  auditLog('get_task'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { workspacePath } = req.query;

    if (!workspacePath) {
      throw new ApiError(
        'workspacePath query parameter is required',
        400,
        'WORKSPACE_PATH_REQUIRED'
      );
    }

    const task = await taskService.getTask(workspacePath as string, req.params.id);

    if (!task) {
      throw new ApiError('Task not found', 404, 'TASK_NOT_FOUND');
    }

    res.json({ task });
  })
);

/**
 * POST /api/tasks
 * Create a new task
 */
router.post(
  '/',
  authenticate,
  auditLog('create_task'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { workspacePath, ...taskData } = req.body;

    if (!workspacePath) {
      throw new ApiError(
        'workspacePath is required in request body',
        400,
        'WORKSPACE_PATH_REQUIRED'
      );
    }

    if (!taskData.projectId) {
      throw new ApiError(
        'projectId is required',
        400,
        'PROJECT_ID_REQUIRED'
      );
    }

    if (!taskData.title) {
      throw new ApiError(
        'title is required',
        400,
        'TITLE_REQUIRED'
      );
    }

    const task = await taskService.createTask(workspacePath, {
      ...taskData,
      state: taskData.state || 'pending',
    });

    // Emit task created event
    taskEventsService.emitTaskCreated(task, workspacePath);

    res.status(201).json({ task });
  })
);

/**
 * PATCH /api/tasks/:id/state
 * Update task state
 */
router.patch(
  '/:id/state',
  authenticate,
  auditLog('update_task_state'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { workspacePath } = req.query;
    const { state } = req.body;

    if (!workspacePath) {
      throw new ApiError(
        'workspacePath query parameter is required',
        400,
        'WORKSPACE_PATH_REQUIRED'
      );
    }

    if (!state) {
      throw new ApiError(
        'state is required in request body',
        400,
        'STATE_REQUIRED'
      );
    }

    // Get current task to get previous state
    const currentTask = await taskService.getTask(workspacePath as string, req.params.id);
    const previousState = currentTask?.state;

    const task = await taskService.updateTaskState(
      workspacePath as string,
      req.params.id,
      state
    );

    if (!task) {
      throw new ApiError('Task not found', 404, 'TASK_NOT_FOUND');
    }

    // Emit task updated event
    taskEventsService.emitTaskUpdated(task, workspacePath as string, previousState);

    res.json({ task });
  })
);

/**
 * PATCH /api/tasks/:id
 * Update task
 */
router.patch(
  '/:id',
  authenticate,
  auditLog('update_task'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { workspacePath } = req.query;
    const updates = req.body;

    if (!workspacePath) {
      throw new ApiError(
        'workspacePath query parameter is required',
        400,
        'WORKSPACE_PATH_REQUIRED'
      );
    }

    // Get current task to get previous state
    const currentTask = await taskService.getTask(workspacePath as string, req.params.id);
    const previousState = currentTask?.state;

    const task = await taskService.updateTask(
      workspacePath as string,
      req.params.id,
      updates
    );

    if (!task) {
      throw new ApiError('Task not found', 404, 'TASK_NOT_FOUND');
    }

    // Emit task updated event
    taskEventsService.emitTaskUpdated(task, workspacePath as string, previousState);

    res.json({ task });
  })
);

/**
 * DELETE /api/tasks/:id
 * Delete a task
 */
router.delete(
  '/:id',
  authenticate,
  auditLog('delete_task'),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { workspacePath } = req.query;

    if (!workspacePath) {
      throw new ApiError(
        'workspacePath query parameter is required',
        400,
        'WORKSPACE_PATH_REQUIRED'
      );
    }

    // Get task before deleting to get project info
    const task = await taskService.getTask(workspacePath as string, req.params.id);

    if (!task) {
      throw new ApiError('Task not found', 404, 'TASK_NOT_FOUND');
    }

    await taskService.deleteTask(workspacePath as string, req.params.id);

    // Emit task deleted event
    taskEventsService.emitTaskDeleted(task.id, task.projectId, workspacePath as string);

    res.json({ message: 'Task deleted successfully' });
  })
);

export default router;