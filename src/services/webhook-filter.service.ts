/**
 * GitHub Webhook Event Filtering Service
 * Implements intelligent filtering for GitHub webhook events
 */

import { WebhookEvent } from '@octokit/webhooks-types';

export interface WebhookFilterConfig {
  enabled: boolean;
  filterActions: string[];
  filterRepos: string[];
  filterBranches: string[];
  skipBots: boolean;
  skipDrafts: boolean;
  minPriority: 'low' | 'medium' | 'high';
}

export class WebhookFilterService {
  private config: WebhookFilterConfig;

  constructor(config?: Partial<WebhookFilterConfig>) {
    this.config = {
      enabled: true,
      filterActions: [],
      filterRepos: [],
      filterBranches: [],
      skipBots: true,
      skipDrafts: true,
      minPriority: 'low',
      ...config,
    };
  }

  /**
   * Check if event should be processed
   */
  shouldProcess(event: WebhookEvent): boolean {
    if (!this.config.enabled) {
      return true;
    }

    // Skip bot events if configured
    if (this.config.skipBots && this.isBotEvent(event)) {
      return false;
    }

    // Filter by action
    if (this.config.filterActions.length > 0) {
      const action = (event as any).action;
      if (action && !this.config.filterActions.includes(action)) {
        return false;
      }
    }

    // Filter by repository
    if (this.config.filterRepos.length > 0) {
      const repo = (event as any).repository?.full_name;
      if (repo && !this.config.filterRepos.includes(repo)) {
        return false;
      }
    }

    // Filter by branch
    if (this.config.filterBranches.length > 0) {
      const branch = this.getBranchFromEvent(event);
      if (branch && !this.config.filterBranches.includes(branch)) {
        return false;
      }
    }

    // Skip drafts if configured
    if (this.config.skipDrafts && this.isDraftEvent(event)) {
      return false;
    }

    // Check priority
    const priority = this.getEventPriority(event);
    if (!this.meetsMinPriority(priority)) {
      return false;
    }

    return true;
  }

  /**
   * Check if event is from a bot
   */
  private isBotEvent(event: WebhookEvent): boolean {
    const sender = (event as any).sender;
    return sender?.type === 'Bot' || sender?.login?.endsWith('[bot]');
  }

  /**
   * Check if event is a draft
   */
  private isDraftEvent(event: WebhookEvent): boolean {
    if ((event as any).pull_request?.draft) {
      return true;
    }
    return false;
  }

  /**
   * Get branch from event
   */
  private getBranchFromEvent(event: WebhookEvent): string | null {
    const payload = event as any;
    
    // Pull request events
    if (payload.pull_request?.head?.ref) {
      return payload.pull_request.head.ref;
    }
    
    // Push events
    if (payload.ref && payload.ref.startsWith('refs/heads/')) {
      return payload.ref.replace('refs/heads/', '');
    }
    
    // Issue events (check if branch mentioned)
    if (payload.issue?.body) {
      const branchMatch = payload.issue.body.match(/branch[:\s]+([\w\-/]+)/i);
      if (branchMatch) {
        return branchMatch[1];
      }
    }
    
    return null;
  }

  /**
   * Get event priority
   */
  private getEventPriority(event: WebhookEvent): 'low' | 'medium' | 'high' {
    const payload = event as any;
    const eventType = payload.action || (event as any).type;

    // High priority events
    if (
      eventType === 'opened' ||
      eventType === 'synchronize' ||
      eventType === 'closed' ||
      eventType === 'merged'
    ) {
      return 'high';
    }

    // Medium priority events
    if (
      eventType === 'labeled' ||
      eventType === 'assigned' ||
      eventType === 'review_requested' ||
      eventType === 'comment'
    ) {
      return 'medium';
    }

    // Low priority events
    return 'low';
  }

  /**
   * Check if priority meets minimum
   */
  private meetsMinPriority(priority: 'low' | 'medium' | 'high'): boolean {
    const priorityLevels = { low: 1, medium: 2, high: 3 };
    const minLevel = priorityLevels[this.config.minPriority];
    const eventLevel = priorityLevels[priority];
    return eventLevel >= minLevel;
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<WebhookFilterConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): WebhookFilterConfig {
    return { ...this.config };
  }
}

export const webhookFilter = new WebhookFilterService();
