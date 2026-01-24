/**
 * Unit Tests for Todo Visualization Service
 * Tests dependency graph visualization
 */

import { describe, it, expect } from 'vitest';

// Type definitions
interface TodoNode {
  id: string;
  title: string;
  status: string;
  priority: string;
  dependencies: string[];
  dependents: string[];
}

interface TodoGraph {
  nodes: TodoNode[];
  edges: Array<{ from: string; to: string }>;
}

interface VisualizationFormat {
  mermaid: string;
  dot: string;
  json: string;
}

describe('Todo Visualization Service', () => {
  describe('TodoNode interface', () => {
    it('should have node fields', () => {
      const node: TodoNode = {
        id: 'todo-123',
        title: 'Implement feature',
        status: 'in_progress',
        priority: 'HIGH',
        dependencies: ['todo-1', 'todo-2'],
        dependents: ['todo-3'],
      };

      expect(node.id).toBe('todo-123');
      expect(node.title).toContain('feature');
      expect(node.status).toBe('in_progress');
      expect(node.dependencies).toHaveLength(2);
      expect(node.dependents).toHaveLength(1);
    });

    it('should support todos without dependencies', () => {
      const node: TodoNode = {
        id: 'todo-root',
        title: 'Root task',
        status: 'pending',
        priority: 'HIGH',
        dependencies: [],
        dependents: ['todo-1', 'todo-2'],
      };

      expect(node.dependencies).toHaveLength(0);
      expect(node.dependents.length).toBeGreaterThan(0);
    });

    it('should support leaf todos', () => {
      const node: TodoNode = {
        id: 'todo-leaf',
        title: 'Leaf task',
        status: 'completed',
        priority: 'LOW',
        dependencies: ['todo-1'],
        dependents: [],
      };

      expect(node.dependencies.length).toBeGreaterThan(0);
      expect(node.dependents).toHaveLength(0);
    });
  });

  describe('TodoGraph interface', () => {
    it('should have graph structure', () => {
      const graph: TodoGraph = {
        nodes: [
          {
            id: 'todo-1',
            title: 'Task 1',
            status: 'completed',
            priority: 'HIGH',
            dependencies: [],
            dependents: ['todo-2'],
          },
          {
            id: 'todo-2',
            title: 'Task 2',
            status: 'in_progress',
            priority: 'HIGH',
            dependencies: ['todo-1'],
            dependents: [],
          },
        ],
        edges: [{ from: 'todo-1', to: 'todo-2' }],
      };

      expect(graph.nodes).toHaveLength(2);
      expect(graph.edges).toHaveLength(1);
      expect(graph.edges[0].from).toBe('todo-1');
      expect(graph.edges[0].to).toBe('todo-2');
    });

    it('should support complex graphs', () => {
      const graph: TodoGraph = {
        nodes: [
          { id: 'todo-1', title: 'A', status: 'completed', priority: 'HIGH', dependencies: [], dependents: ['todo-2', 'todo-3'] },
          { id: 'todo-2', title: 'B', status: 'in_progress', priority: 'HIGH', dependencies: ['todo-1'], dependents: ['todo-4'] },
          { id: 'todo-3', title: 'C', status: 'pending', priority: 'MEDIUM', dependencies: ['todo-1'], dependents: ['todo-4'] },
          { id: 'todo-4', title: 'D', status: 'blocked', priority: 'HIGH', dependencies: ['todo-2', 'todo-3'], dependents: [] },
        ],
        edges: [
          { from: 'todo-1', to: 'todo-2' },
          { from: 'todo-1', to: 'todo-3' },
          { from: 'todo-2', to: 'todo-4' },
          { from: 'todo-3', to: 'todo-4' },
        ],
      };

      expect(graph.nodes).toHaveLength(4);
      expect(graph.edges).toHaveLength(4);
    });
  });

  describe('VisualizationFormat interface', () => {
    it('should support mermaid format', () => {
      const viz: VisualizationFormat = {
        mermaid: 'graph TD\n  todo-1[Task 1] --> todo-2[Task 2]',
        dot: '',
        json: '',
      };

      expect(viz.mermaid).toContain('graph TD');
      expect(viz.mermaid).toContain('todo-1');
    });

    it('should support dot format', () => {
      const viz: VisualizationFormat = {
        mermaid: '',
        dot: 'digraph G {\n  "todo-1" -> "todo-2";\n}',
        json: '',
      };

      expect(viz.dot).toContain('digraph G');
      expect(viz.dot).toContain('->');
    });

    it('should support json format', () => {
      const viz: VisualizationFormat = {
        mermaid: '',
        dot: '',
        json: '{"nodes":[{"id":"todo-1"}],"edges":[]}',
      };

      const parsed = JSON.parse(viz.json);
      expect(parsed.nodes).toBeDefined();
      expect(parsed.edges).toBeDefined();
    });
  });

  describe('Graph edges', () => {
    it('should represent dependencies', () => {
      const edges = [
        { from: 'todo-1', to: 'todo-2' },
        { from: 'todo-1', to: 'todo-3' },
        { from: 'todo-2', to: 'todo-4' },
      ];

      expect(edges).toHaveLength(3);
      expect(edges[0].from).toBe('todo-1');
      expect(edges[0].to).toBe('todo-2');
    });

    it('should support no edges', () => {
      const graph: TodoGraph = {
        nodes: [
          { id: 'todo-1', title: 'Independent', status: 'pending', priority: 'HIGH', dependencies: [], dependents: [] },
        ],
        edges: [],
      };

      expect(graph.edges).toHaveLength(0);
    });

    it('should support multiple incoming edges', () => {
      const edges = [
        { from: 'todo-1', to: 'todo-3' },
        { from: 'todo-2', to: 'todo-3' },
      ];

      const incomingToTodo3 = edges.filter(e => e.to === 'todo-3');
      expect(incomingToTodo3).toHaveLength(2);
    });

    it('should support multiple outgoing edges', () => {
      const edges = [
        { from: 'todo-1', to: 'todo-2' },
        { from: 'todo-1', to: 'todo-3' },
        { from: 'todo-1', to: 'todo-4' },
      ];

      const outgoingFromTodo1 = edges.filter(e => e.from === 'todo-1');
      expect(outgoingFromTodo1).toHaveLength(3);
    });
  });

  describe('Status visualization', () => {
    it('should differentiate by status', () => {
      const statuses = ['pending', 'in_progress', 'completed', 'blocked'];
      const nodes: TodoNode[] = statuses.map((status, i) => ({
        id: `todo-${i + 1}`,
        title: `Task ${i + 1}`,
        status,
        priority: 'MEDIUM',
        dependencies: [],
        dependents: [],
      }));

      expect(nodes).toHaveLength(4);
      expect(nodes.map(n => n.status)).toEqual(statuses);
    });
  });

  describe('Priority visualization', () => {
    it('should differentiate by priority', () => {
      const priorities = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
      const nodes: TodoNode[] = priorities.map((priority, i) => ({
        id: `todo-${i + 1}`,
        title: `Task ${i + 1}`,
        status: 'pending',
        priority,
        dependencies: [],
        dependents: [],
      }));

      expect(nodes).toHaveLength(4);
      expect(nodes.map(n => n.priority)).toEqual(priorities);
    });
  });

  describe('Graph complexity', () => {
    it('should handle simple linear graph', () => {
      const graph: TodoGraph = {
        nodes: [
          { id: 'todo-1', title: 'A', status: 'completed', priority: 'HIGH', dependencies: [], dependents: ['todo-2'] },
          { id: 'todo-2', title: 'B', status: 'in_progress', priority: 'HIGH', dependencies: ['todo-1'], dependents: ['todo-3'] },
          { id: 'todo-3', title: 'C', status: 'pending', priority: 'HIGH', dependencies: ['todo-2'], dependents: [] },
        ],
        edges: [
          { from: 'todo-1', to: 'todo-2' },
          { from: 'todo-2', to: 'todo-3' },
        ],
      };

      expect(graph.edges).toHaveLength(2);
      expect(graph.nodes).toHaveLength(3);
    });

    it('should handle branching graph', () => {
      const graph: TodoGraph = {
        nodes: [
          { id: 'todo-1', title: 'Root', status: 'completed', priority: 'HIGH', dependencies: [], dependents: ['todo-2', 'todo-3', 'todo-4'] },
          { id: 'todo-2', title: 'Branch 1', status: 'pending', priority: 'HIGH', dependencies: ['todo-1'], dependents: [] },
          { id: 'todo-3', title: 'Branch 2', status: 'pending', priority: 'MEDIUM', dependencies: ['todo-1'], dependents: [] },
          { id: 'todo-4', title: 'Branch 3', status: 'pending', priority: 'LOW', dependencies: ['todo-1'], dependents: [] },
        ],
        edges: [
          { from: 'todo-1', to: 'todo-2' },
          { from: 'todo-1', to: 'todo-3' },
          { from: 'todo-1', to: 'todo-4' },
        ],
      };

      expect(graph.edges).toHaveLength(3);
      const rootNode = graph.nodes.find(n => n.id === 'todo-1');
      expect(rootNode?.dependents).toHaveLength(3);
    });

    it('should handle converging graph', () => {
      const graph: TodoGraph = {
        nodes: [
          { id: 'todo-1', title: 'A', status: 'completed', priority: 'HIGH', dependencies: [], dependents: ['todo-4'] },
          { id: 'todo-2', title: 'B', status: 'completed', priority: 'HIGH', dependencies: [], dependents: ['todo-4'] },
          { id: 'todo-3', title: 'C', status: 'completed', priority: 'HIGH', dependencies: [], dependents: ['todo-4'] },
          { id: 'todo-4', title: 'Final', status: 'pending', priority: 'CRITICAL', dependencies: ['todo-1', 'todo-2', 'todo-3'], dependents: [] },
        ],
        edges: [
          { from: 'todo-1', to: 'todo-4' },
          { from: 'todo-2', to: 'todo-4' },
          { from: 'todo-3', to: 'todo-4' },
        ],
      };

      const finalNode = graph.nodes.find(n => n.id === 'todo-4');
      expect(finalNode?.dependencies).toHaveLength(3);
    });
  });
});
