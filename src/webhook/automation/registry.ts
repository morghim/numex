/**
 * GitHub event automation registry (Issue #88)
 * Maps event types to handlers; webhook routes dispatch via registry instead of if/else.
 */

import type { Request, Response } from 'express';

export type WebhookRouteHandler = (
  req: Request,
  res: Response
) => void | Promise<void>;

/**
 * Registry of GitHub webhook event type → handler.
 * New handlers can be registered without editing the route switcher.
 */
export class GitHubEventAutomationRegistry {
  private handlers = new Map<string, WebhookRouteHandler>();

  register(eventType: string, handler: WebhookRouteHandler): void {
    const key = eventType.toLowerCase();
    this.handlers.set(key, handler);
  }

  getHandler(eventType: string): WebhookRouteHandler | undefined {
    return this.handlers.get(eventType.toLowerCase());
  }

  /**
   * Dispatch by event type. Calls handler if registered; otherwise no-op (caller sends "ignored").
   */
  async handle(eventType: string, req: Request, res: Response): Promise<boolean> {
    const handler = this.getHandler(eventType);
    if (!handler) {
      return false;
    }
    await Promise.resolve(handler(req, res));
    return true;
  }

  hasHandler(eventType: string): boolean {
    return this.handlers.has(eventType.toLowerCase());
  }
}
