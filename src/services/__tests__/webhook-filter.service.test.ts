/**
 * Unit Tests for Webhook Filter Service
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { WebhookFilterService, WebhookFilterConfig } from '../webhook-filter.service.js';
import { WebhookEvent } from '@octokit/webhooks-types';

describe('WebhookFilterService', () => {
  let service: WebhookFilterService;

  beforeEach(() => {
    service = new WebhookFilterService();
  });

  describe('Constructor', () => {
    it('should create service with default config', () => {
      const defaultService = new WebhookFilterService();
      const config = defaultService.getConfig();
      
      expect(config.enabled).toBe(true);
      expect(config.filterActions).toEqual([]);
      expect(config.filterRepos).toEqual([]);
      expect(config.filterBranches).toEqual([]);
      expect(config.skipBots).toBe(true);
      expect(config.skipDrafts).toBe(true);
      expect(config.minPriority).toBe('low');
    });

    it('should create service with custom config', () => {
      const customConfig: Partial<WebhookFilterConfig> = {
        enabled: false,
        skipBots: false,
        minPriority: 'high',
      };
      const customService = new WebhookFilterService(customConfig);
      const config = customService.getConfig();
      
      expect(config.enabled).toBe(false);
      expect(config.skipBots).toBe(false);
      expect(config.minPriority).toBe('high');
    });
  });

  describe('shouldProcess', () => {
    it('should process all events when disabled', () => {
      service.updateConfig({ enabled: false });
      
      const event = { type: 'issues', action: 'opened' } as WebhookEvent;
      expect(service.shouldProcess(event)).toBe(true);
    });

    it('should skip bot events when skipBots is true', () => {
      service.updateConfig({ skipBots: true });
      
      const botEvent = {
        type: 'issues',
        action: 'opened',
        sender: { type: 'Bot', login: 'bot[bot]' },
      } as any;
      
      expect(service.shouldProcess(botEvent)).toBe(false);
    });

    it('should allow bot events when skipBots is false', () => {
      service.updateConfig({ skipBots: false });
      
      const botEvent = {
        type: 'issues',
        action: 'opened',
        sender: { type: 'Bot', login: 'bot[bot]' },
      } as any;
      
      expect(service.shouldProcess(botEvent)).toBe(true);
    });

    it('should filter by action when filterActions is set', () => {
      service.updateConfig({ filterActions: ['opened', 'closed'] });
      
      const openedEvent = { type: 'issues', action: 'opened' } as any;
      const closedEvent = { type: 'issues', action: 'closed' } as any;
      const labeledEvent = { type: 'issues', action: 'labeled' } as any;
      
      expect(service.shouldProcess(openedEvent)).toBe(true);
      expect(service.shouldProcess(closedEvent)).toBe(true);
      expect(service.shouldProcess(labeledEvent)).toBe(false);
    });

    it('should filter by repository when filterRepos is set', () => {
      service.updateConfig({ filterRepos: ['owner/repo1', 'owner/repo2'] });
      
      const event1 = {
        type: 'issues',
        repository: { full_name: 'owner/repo1' },
      } as any;
      const event2 = {
        type: 'issues',
        repository: { full_name: 'owner/repo3' },
      } as any;
      
      expect(service.shouldProcess(event1)).toBe(true);
      expect(service.shouldProcess(event2)).toBe(false);
    });

    it('should filter by branch when filterBranches is set', () => {
      service.updateConfig({ filterBranches: ['main', 'develop'] });
      
      const prEvent = {
        type: 'pull_request',
        pull_request: { head: { ref: 'main' } },
      } as any;
      const prEventOther = {
        type: 'pull_request',
        pull_request: { head: { ref: 'feature' } },
      } as any;
      
      expect(service.shouldProcess(prEvent)).toBe(true);
      expect(service.shouldProcess(prEventOther)).toBe(false);
    });

    it('should skip draft PRs when skipDrafts is true', () => {
      service.updateConfig({ skipDrafts: true });
      
      const draftEvent = {
        type: 'pull_request',
        pull_request: { draft: true },
      } as any;
      const nonDraftEvent = {
        type: 'pull_request',
        pull_request: { draft: false },
      } as any;
      
      expect(service.shouldProcess(draftEvent)).toBe(false);
      expect(service.shouldProcess(nonDraftEvent)).toBe(true);
    });

    it('should allow draft PRs when skipDrafts is false', () => {
      service.updateConfig({ skipDrafts: false });
      
      const draftEvent = {
        type: 'pull_request',
        pull_request: { draft: true },
      } as any;
      
      expect(service.shouldProcess(draftEvent)).toBe(true);
    });

    it('should filter by minimum priority', () => {
      service.updateConfig({ minPriority: 'high' });
      
      const highPriorityEvent = { type: 'issues', action: 'opened' } as any;
      const mediumPriorityEvent = { type: 'issues', action: 'labeled' } as any;
      const lowPriorityEvent = { type: 'issues', action: 'unlabeled' } as any;
      
      expect(service.shouldProcess(highPriorityEvent)).toBe(true);
      expect(service.shouldProcess(mediumPriorityEvent)).toBe(false);
      expect(service.shouldProcess(lowPriorityEvent)).toBe(false);
    });

    it('should process event when all filters pass', () => {
      service.updateConfig({
        filterActions: ['opened'],
        filterRepos: ['owner/repo'],
        minPriority: 'low',
      });
      
      const event = {
        type: 'issues',
        action: 'opened',
        repository: { full_name: 'owner/repo' },
        sender: { type: 'User', login: 'user' },
      } as any;
      
      expect(service.shouldProcess(event)).toBe(true);
    });
  });

  describe('getBranchFromEvent', () => {
    it('should extract branch from pull request event', () => {
      const prEvent = {
        type: 'pull_request',
        pull_request: { head: { ref: 'feature-branch' } },
      } as any;
      
      // This is tested indirectly through shouldProcess
      service.updateConfig({ filterBranches: ['feature-branch'] });
      expect(service.shouldProcess(prEvent)).toBe(true);
    });

    it('should extract branch from push event', () => {
      const pushEvent = {
        type: 'push',
        ref: 'refs/heads/main',
      } as any;
      
      service.updateConfig({ filterBranches: ['main'] });
      expect(service.shouldProcess(pushEvent)).toBe(true);
    });

    it('should extract branch from issue body', () => {
      const issueEvent = {
        type: 'issues',
        issue: { body: 'This is for branch: feature/new-feature' },
      } as any;
      
      service.updateConfig({ filterBranches: ['feature/new-feature'] });
      expect(service.shouldProcess(issueEvent)).toBe(true);
    });
  });

  describe('getEventPriority', () => {
    it('should return high priority for opened events', () => {
      const event = { type: 'issues', action: 'opened' } as any;
      service.updateConfig({ minPriority: 'high' });
      expect(service.shouldProcess(event)).toBe(true);
    });

    it('should return high priority for synchronize events', () => {
      const event = { type: 'pull_request', action: 'synchronize' } as any;
      service.updateConfig({ minPriority: 'high' });
      expect(service.shouldProcess(event)).toBe(true);
    });

    it('should return medium priority for labeled events', () => {
      const event = { type: 'issues', action: 'labeled' } as any;
      service.updateConfig({ minPriority: 'medium' });
      expect(service.shouldProcess(event)).toBe(true);
    });

    it('should return low priority for unknown events', () => {
      const event = { type: 'issues', action: 'unknown' } as any;
      service.updateConfig({ minPriority: 'low' });
      expect(service.shouldProcess(event)).toBe(true);
    });
  });

  describe('updateConfig', () => {
    it('should update configuration', () => {
      service.updateConfig({ skipBots: false, minPriority: 'high' });
      const config = service.getConfig();
      
      expect(config.skipBots).toBe(false);
      expect(config.minPriority).toBe('high');
      expect(config.enabled).toBe(true); // Other values unchanged
    });

    it('should merge partial configuration', () => {
      const originalConfig = service.getConfig();
      service.updateConfig({ skipBots: false });
      const newConfig = service.getConfig();
      
      expect(newConfig.skipBots).toBe(false);
      expect(newConfig.enabled).toBe(originalConfig.enabled);
      expect(newConfig.minPriority).toBe(originalConfig.minPriority);
    });
  });

  describe('getConfig', () => {
    it('should return current configuration', () => {
      const config = service.getConfig();
      expect(config).toHaveProperty('enabled');
      expect(config).toHaveProperty('filterActions');
      expect(config).toHaveProperty('filterRepos');
      expect(config).toHaveProperty('filterBranches');
      expect(config).toHaveProperty('skipBots');
      expect(config).toHaveProperty('skipDrafts');
      expect(config).toHaveProperty('minPriority');
    });

    it('should return a copy of configuration', () => {
      const config1 = service.getConfig();
      service.updateConfig({ skipBots: false });
      const config2 = service.getConfig();
      
      expect(config1.skipBots).toBe(true);
      expect(config2.skipBots).toBe(false);
    });
  });
});
