/**
 * Knowledge Base Service: multi-workspace and path normalization
 * Ensures path resolution and workspace isolation
 */

import * as path from 'path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestDatabase, createTestWorkspace, cleanupTestWorkspace } from '../../__tests__/helpers/test-db.js';
import { createTestProject } from '../../__tests__/helpers/test-fixtures.js';
import { knowledgeBaseService } from '../knowledge-base.service.js';

describe('Knowledge Base Service (multi-workspace and path normalization)', () => {
  let workspaceA: string;
  let workspaceB: string;
  let dbA: TestDatabase;
  let dbB: TestDatabase;

  beforeEach(async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    workspaceA = await createTestWorkspace(`kb-multi-a-${suffix}`);
    workspaceB = await createTestWorkspace(`kb-multi-b-${suffix}`);
    dbA = new TestDatabase(workspaceA, 'kb-a');
    dbB = new TestDatabase(workspaceB, 'kb-b');
    const managerA = await dbA.initialize();
    const managerB = await dbB.initialize();

    const projectA = createTestProject(managerA, {
      workspacePath: workspaceA,
      name: 'project-kb-multi-a',
      id: 'proj-kb-a',
    });
    const projectB = createTestProject(managerB, {
      workspacePath: workspaceB,
      name: 'project-kb-multi-b',
      id: 'proj-kb-b',
    });

    const db = managerA.getDatabase();
    db.prepare(`
      INSERT INTO agents (id, project_id, type, name, capabilities, specializations,
                         file_patterns, file_mappings, labels, prompt_config, limits_config)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'agent-1',
      projectA.id,
      'main',
      'Test Agent',
      JSON.stringify({}),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify({}),
      JSON.stringify({})
    );
    db.prepare(`
      INSERT INTO tasks (id, project_id, title, state, workspace_path)
      VALUES (?, ?, ?, ?, ?)
    `).run('task-1', projectA.id, 'Test Task', 'BACKLOG', workspaceA);

    const db2 = managerB.getDatabase();
    db2.prepare(`
      INSERT INTO agents (id, project_id, type, name, capabilities, specializations,
                         file_patterns, file_mappings, labels, prompt_config, limits_config)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'agent-1',
      projectB.id,
      'main',
      'Test Agent B',
      JSON.stringify({}),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify({}),
      JSON.stringify({})
    );
    db2.prepare(`
      INSERT INTO tasks (id, project_id, title, state, workspace_path)
      VALUES (?, ?, ?, ?, ?)
    `).run('task-1', projectB.id, 'Test Task B', 'BACKLOG', workspaceB);

    managerA.close();
    managerB.close();
  });

  afterEach(async () => {
    await dbA.cleanup();
    await dbB.cleanup();
    await cleanupTestWorkspace(workspaceA);
    await cleanupTestWorkspace(workspaceB);
  });

  it('should isolate workspaces: entry in A not visible in B', async () => {
    await knowledgeBaseService.addEntry(workspaceA, {
      agentId: 'agent-1',
      contentType: 'documentation',
      content: { title: 'Doc in A', body: 'Only in workspace A' },
    });

    const listA = await knowledgeBaseService.getEntriesByProject(workspaceA);
    const listB = await knowledgeBaseService.getEntriesByProject(workspaceB);

    expect(listA.length).toBe(1);
    expect(listB.length).toBe(0);
    expect(listA[0].content).toMatchObject({ title: 'Doc in A' });
  });

  it('should return same entries when path is absolute vs relative (same workspace)', async () => {
    await knowledgeBaseService.addEntry(workspaceA, {
      agentId: 'agent-1',
      contentType: 'api',
      content: { endpoint: '/api/health' },
    });

    const absolutePath = path.resolve(workspaceA);
    const relativePath = path.relative(process.cwd(), workspaceA) || '.';
    const fromAbsolute = await knowledgeBaseService.getEntriesByProject(absolutePath);
    const fromRelative = await knowledgeBaseService.getEntriesByProject(relativePath);

    expect(fromAbsolute.length).toBe(1);
    expect(fromRelative.length).toBe(1);
    expect(fromAbsolute[0].id).toBe(fromRelative[0].id);
  });

  it('should support CRUD across normalized paths', async () => {
    const added = await knowledgeBaseService.addEntry(workspaceA, {
      agentId: 'agent-1',
      contentType: 'decision',
      content: { title: 'Use SQLite', context: 'Local dev' },
    });

    const byAbsolute = await knowledgeBaseService.getEntry(path.resolve(workspaceA), added.id);
    expect(byAbsolute).not.toBeNull();
    expect(byAbsolute!.content).toMatchObject({ title: 'Use SQLite' });

    const updated = await knowledgeBaseService.updateEntry(
      workspaceA + '/', // trailing slash
      added.id,
      { content: { title: 'Use SQLite', context: 'Local dev', updated: true } }
    );
    expect(updated).not.toBeNull();
    expect((updated!.content as any).updated).toBe(true);

    const afterUpdate = await knowledgeBaseService.getEntry(workspaceA, added.id);
    expect((afterUpdate!.content as any).updated).toBe(true);

    await knowledgeBaseService.deleteEntry(path.resolve(workspaceA), added.id);
    const afterDelete = await knowledgeBaseService.getEntriesByProject(workspaceA);
    expect(afterDelete.length).toBe(0);
  });
});
