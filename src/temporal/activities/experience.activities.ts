import { logger } from '../../utils/logger.js';
import { experienceService, type ExperienceObject } from '../../services/experience.service.js';

export async function captureExperienceActivity(
  workspacePath: string,
  payload: ExperienceObject
): Promise<string> {
  const id = await experienceService.captureExperience(workspacePath, payload);
  logger.info('🧠 Experience captured', {
    experienceId: id,
    taskId: payload.taskId,
    stage: payload.stage,
    outcome: payload.outcome,
  });
  return id;
}
