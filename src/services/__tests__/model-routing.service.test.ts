import { describe, expect, it } from 'vitest';
import { modelRoutingService } from '../model-routing.service.js';

describe('ModelRoutingService', () => {
  it('returns default stage route when no special context', () => {
    const route = modelRoutingService.route('planning');
    expect(route.stage).toBe('planning');
    expect(route.model).toBeTypeOf('string');
    expect(route.reason).toBe('stage-default');
  });

  it('routes high-risk coding stage to review model policy', () => {
    const route = modelRoutingService.route('coding', { risk: 0.9 });
    expect(route.stage).toBe('coding');
    expect(route.reason).toBe('high-risk-coding-route-to-review-model');
  });

  it('routes cost-sensitive review to triage model policy', () => {
    const route = modelRoutingService.route('review', { costSensitivity: 0.9 });
    expect(route.stage).toBe('review');
    expect(route.reason).toBe('cost-sensitive-route');
  });

  it('routeAllStages returns decisions for every stage', () => {
    const all = modelRoutingService.routeAllStages();
    expect(all).toHaveLength(5);
    const stages = all.map((r) => r.stage);
    expect(stages).toContain('triage');
    expect(stages).toContain('planning');
    expect(stages).toContain('coding');
    expect(stages).toContain('review');
    expect(stages).toContain('planValidation');
  });

  it('route planValidation stage uses default', () => {
    const route = modelRoutingService.route('planValidation');
    expect(route.stage).toBe('planValidation');
    expect(route.reason).toBe('stage-default');
  });

  it('routes coding with risk at boundary 0.75 to review model', () => {
    const route = modelRoutingService.route('coding', { risk: 0.75 });
    expect(route.reason).toBe('high-risk-coding-route-to-review-model');
    expect(route.model).toBeDefined();
  });

  it('does not route to review model when risk just below 0.75', () => {
    const route = modelRoutingService.route('coding', { risk: 0.74 });
    expect(route.reason).toBe('stage-default');
  });

  it('routes review with costSensitivity at boundary 0.8 to triage', () => {
    const route = modelRoutingService.route('review', { costSensitivity: 0.8 });
    expect(route.reason).toBe('cost-sensitive-route');
    expect(route.model).toBeDefined();
  });

  it('routeAllStages with context passes context to each stage', () => {
    const all = modelRoutingService.routeAllStages({ risk: 0.9 });
    const codingRoute = all.find((r) => r.stage === 'coding');
    expect(codingRoute!.reason).toBe('high-risk-coding-route-to-review-model');
  });
});
