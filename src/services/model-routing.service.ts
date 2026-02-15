import { config } from '../config/index.js';

export type ModelStage = 'triage' | 'planning' | 'coding' | 'review' | 'planValidation';

export interface ModelRoutingDecision {
  stage: ModelStage;
  model: string;
  reason: string;
}

export class ModelRoutingService {
  private readonly defaultRoutes: Record<ModelStage, string> = {
    triage: config.modelRouting?.triage || config.model || 'auto',
    planning: config.modelRouting?.planning || config.model || 'auto',
    coding: config.modelRouting?.coding || config.model || 'auto',
    review: config.modelRouting?.review || config.model || 'auto',
    planValidation: config.modelRouting?.planValidation || config.modelRouting?.review || config.model || 'auto',
  };

  route(stage: ModelStage, context?: { risk?: number; costSensitivity?: number }): ModelRoutingDecision {
    // Simple policy:
    // - High risk prefers review model when available.
    // - Cost-sensitive requests can fall back to triage model.
    if ((context?.risk || 0) >= 0.75 && stage === 'coding') {
      return {
        stage,
        model: this.defaultRoutes.review || this.defaultRoutes.coding,
        reason: 'high-risk-coding-route-to-review-model',
      };
    }

    if ((context?.costSensitivity || 0) >= 0.8 && stage === 'review') {
      return {
        stage,
        model: this.defaultRoutes.triage || this.defaultRoutes.review,
        reason: 'cost-sensitive-route',
      };
    }

    return {
      stage,
      model: this.defaultRoutes[stage],
      reason: 'stage-default',
    };
  }

  routeAllStages(context?: { risk?: number; costSensitivity?: number }): ModelRoutingDecision[] {
    return (['triage', 'planning', 'coding', 'review', 'planValidation'] as ModelStage[]).map((stage) =>
      this.route(stage, context)
    );
  }
}

export const modelRoutingService = new ModelRoutingService();
