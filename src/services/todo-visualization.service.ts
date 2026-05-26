/**
 * Todo Dependency Visualization Service
 * Generates visual representations of todo dependencies
 */

import * as path from 'path';
import { createProjectDatabase } from '../database/db.js';
import { TodoRepository, Todo } from '../database/repositories/todo.repository.js';

export interface TodoNode {
  id: string;
  title: string;
  status: string;
  priority: string;
  dependencies: string[];
  dependents: string[];
}

export interface TodoGraph {
  nodes: TodoNode[];
  edges: Array<{ from: string; to: string }>;
}

export interface VisualizationFormat {
  mermaid: string;
  dot: string;
  json: string;
}

export class TodoVisualizationService {
  /**
   * Get database manager for a project
   */
  private getDbManager(workspacePath: string) {
    const resolvedPath = path.resolve(workspacePath);
    return createProjectDatabase(resolvedPath);
  }

  /**
   * Build dependency graph for todos
   */
  async buildDependencyGraph(
    workspacePath: string,
    taskId: string
  ): Promise<TodoGraph> {
    const resolvedPath = path.resolve(workspacePath);
    const dbManager = this.getDbManager(resolvedPath);
    await dbManager.initialize();

    try {
      const todoRepo = new TodoRepository(dbManager);
      const todos = todoRepo.getByTaskId(taskId);

      const nodes: TodoNode[] = [];
      const edges: Array<{ from: string; to: string }> = [];

      for (const todo of todos) {
        const dependencies = todoRepo.getDependencies(todo.id);
        const dependents = todoRepo.getDependents(todo.id);

        nodes.push({
          id: todo.id,
          title: todo.title,
          status: todo.status,
          priority: todo.priority,
          dependencies: dependencies.map((d) => d.id),
          dependents: dependents.map((d) => d.id),
        });

        // Add edges (dependencies)
        for (const dep of dependencies) {
          edges.push({ from: dep.id, to: todo.id });
        }
      }

      return { nodes, edges };
    } finally {
      dbManager.close();
    }
  }

  /**
   * Generate Mermaid diagram
   */
  async generateMermaidDiagram(
    workspacePath: string,
    taskId: string
  ): Promise<string> {
    const graph = await this.buildDependencyGraph(workspacePath, taskId);

    const statusColors: Record<string, string> = {
      pending: '#yellow',
      in_progress: '#orange',
      completed: '#green',
      blocked: '#red',
    };

    const priorityShapes: Record<string, string> = {
      critical: '(((',
      high: '((',
      medium: '(',
      low: '[',
    };

    let mermaid = 'graph TD\n';
    mermaid += '  classDef pending fill:#fff4cc,stroke:#ffd700\n';
    mermaid += '  classDef in_progress fill:#ffe6cc,stroke:#ff9900\n';
    mermaid += '  classDef completed fill:#ccffcc,stroke:#00cc00\n';
    mermaid += '  classDef blocked fill:#ffcccc,stroke:#cc0000\n\n';

    // Add nodes
    for (const node of graph.nodes) {
      const shortTitle = node.title.length > 30 ? node.title.substring(0, 27) + '...' : node.title;
      const shape = priorityShapes[node.priority] || '[';
      const closing = node.priority === 'critical' ? ')))' : node.priority === 'high' ? '))' : node.priority === 'medium' ? ')' : ']';
      
      mermaid += `  ${node.id}${shape}"${shortTitle}"${closing}\n`;
      mermaid += `  class ${node.id} ${node.status}\n`;
    }

    mermaid += '\n';

    // Add edges
    for (const edge of graph.edges) {
      mermaid += `  ${edge.from} --> ${edge.to}\n`;
    }

    return mermaid;
  }

  /**
   * Generate Graphviz DOT format
   */
  async generateDotDiagram(
    workspacePath: string,
    taskId: string
  ): Promise<string> {
    const graph = await this.buildDependencyGraph(workspacePath, taskId);

    let dot = 'digraph TodoDependencies {\n';
    dot += '  rankdir=TB;\n';
    dot += '  node [shape=box, style=rounded];\n\n';

    // Add nodes
    for (const node of graph.nodes) {
      const shortTitle = node.title.replace(/"/g, '\\"');
      const color = {
        pending: 'yellow',
        in_progress: 'orange',
        completed: 'green',
        blocked: 'red',
      }[node.status] || 'gray';

      dot += `  "${node.id}" [label="${shortTitle}", fillcolor="${color}", style="filled,rounded"];\n`;
    }

    dot += '\n';

    // Add edges
    for (const edge of graph.edges) {
      dot += `  "${edge.from}" -> "${edge.to}";\n`;
    }

    dot += '}\n';

    return dot;
  }

  /**
   * Generate all visualization formats
   */
  async generateVisualizations(
    workspacePath: string,
    taskId: string
  ): Promise<VisualizationFormat> {
    const graph = await this.buildDependencyGraph(workspacePath, taskId);
    const mermaid = await this.generateMermaidDiagram(workspacePath, taskId);
    const dot = await this.generateDotDiagram(workspacePath, taskId);
    const json = JSON.stringify(graph, null, 2);

    return { mermaid, dot, json };
  }
}

export const todoVisualizationService = new TodoVisualizationService();
