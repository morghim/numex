/**
 * DesignService unit tests: CRUD, workspace validation, id collision.
 */

import { join } from 'path';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { designService, ensureWorkspaceValid } from '../design.service.js';

describe('DesignService', () => {
  let workspacePath: string;

  beforeEach(() => {
    workspacePath = mkdtempSync(join(tmpdir(), 'design-service-test-'));
  });

  afterEach(() => {
    try {
      rmSync(workspacePath, { recursive: true });
    } catch {
      // ignore
    }
  });

  it('ensureWorkspaceValid throws if path does not exist', async () => {
    await expect(ensureWorkspaceValid(join(workspacePath, 'nonexistent'))).rejects.toThrow(
      /does not exist or is not writable/
    );
  });

  it('create list show delete (logo)', async () => {
    const created = await designService.create(workspacePath, {
      type: 'logo',
      text: 'Test',
      shape: 'circle',
    });
    expect(created.id).toMatch(/^design-/);
    expect(created.type).toBe('logo');
    expect(created.artifactPaths).toContain('logo.svg');

    const list = await designService.list(workspacePath);
    expect(list.length).toBe(1);
    expect(list[0].id).toBe(created.id);

    const show = await designService.get(workspacePath, created.id);
    expect(show).not.toBeNull();
    expect(show!.id).toBe(created.id);

    const del = await designService.delete(workspacePath, created.id);
    expect(del.deleted).toBe(created.id);
    const after = await designService.get(workspacePath, created.id);
    expect(after).toBeNull();
  });

  it('design_create with existing id returns error', async () => {
    const created = await designService.create(workspacePath, { type: 'logo', id: 'my-id' });
    expect(created.id).toBe('my-id');
    await expect(
      designService.create(workspacePath, { type: 'logo', id: 'my-id' })
    ).rejects.toThrow(/already exists/);
  });

  it('design_update merges params and re-generates logo', async () => {
    const created = await designService.create(workspacePath, {
      type: 'logo',
      text: 'Old',
      shape: 'circle',
    });
    const updated = await designService.update(workspacePath, created.id, {
      text: 'New',
      primary_color: '#ff0000',
    });
    expect(updated).not.toBeNull();
    expect(updated!.params?.text).toBe('New');
    expect(updated!.params?.primary_color).toBe('#ff0000');
  });

  it('design_delete is idempotent', async () => {
    const result = await designService.delete(workspacePath, 'non-existent-id');
    expect(result.deleted).toBe('non-existent-id');
  });

  it('design_list with type filter and limit', async () => {
    await designService.create(workspacePath, { type: 'logo' });
    await designService.create(workspacePath, { type: 'logo' });
    const list = await designService.list(workspacePath, 'logo', 1);
    expect(list.length).toBe(1);
    const all = await designService.list(workspacePath, undefined, 10);
    expect(all.length).toBe(2);
  });
});
