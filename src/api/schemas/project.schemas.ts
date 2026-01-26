/**
 * Project Validation Schemas
 */

import { z } from 'zod';

export const createProjectSchema = z.object({
  workspacePath: z.string().min(1, 'Workspace path is required'),
  name: z.string().optional(),
  githubRepo: z.string().optional(),
  description: z.string().optional(),
});

export const projectParamsSchema = z.object({
  id: z.string().uuid('Invalid project ID'),
});

export const projectQuerySchema = z.object({
  workspacePath: z.string().optional(),
});
