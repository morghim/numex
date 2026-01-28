/**
 * Task Events Service
 * Event emitter for task status updates to support WebSocket broadcasting
 */

import { EventEmitter2 } from 'eventemitter2';
import type { Task } from '../database/repositories/task.repository.js';

export interface TaskUpdateEvent {
  type: 'task.created' | 'task.updated' | 'task.state-changed' | 'task.deleted';
  task: Task;
  previousState?: string;
  workspacePath: string;
  projectId: string;
}

class TaskEventsService {
  private emitter: EventEmitter2;

  constructor() {
    this.emitter = new EventEmitter2({
      wildcard: true,
      delimiter: '.',
      maxListeners: 100,
    });
  }

  /**
   * Emit task created event
   */
  emitTaskCreated(task: Task, workspacePath: string): void {
    const event: TaskUpdateEvent = {
      type: 'task.created',
      task,
      workspacePath,
      projectId: task.projectId,
    };
    this.emitter.emit('task.created', event);
    // Also emit generic update for clients listening to all updates
    this.emitter.emit('task.updated', event);
  }

  /**
   * Emit task updated event
   */
  emitTaskUpdated(task: Task, workspacePath: string, previousState?: string): void {
    const event: TaskUpdateEvent = {
      type: 'task.updated',
      task,
      previousState,
      workspacePath,
      projectId: task.projectId,
    };
    this.emitter.emit('task.updated', event);

    // If state changed, emit specific state change event
    if (previousState && previousState !== task.state) {
      const stateEvent: TaskUpdateEvent = {
        type: 'task.state-changed',
        task,
        previousState,
        workspacePath,
        projectId: task.projectId,
      };
      this.emitter.emit('task.state-changed', stateEvent);
    }
  }

  /**
   * Emit task deleted event
   */
  emitTaskDeleted(taskId: string, projectId: string, workspacePath: string): void {
    const event: TaskUpdateEvent = {
      type: 'task.deleted',
      task: {
        id: taskId,
        projectId,
      } as Task,
      workspacePath,
      projectId,
    };
    this.emitter.emit('task.deleted', event);
  }

  /**
   * Subscribe to task events
   */
  on(event: string, listener: (event: TaskUpdateEvent) => void): void {
    this.emitter.on(event, listener);
  }

  /**
   * Subscribe to all task events
   */
  onAny(listener: (event: TaskUpdateEvent) => void): void {
    this.emitter.onAny(listener);
  }

  /**
   * Unsubscribe from task events
   */
  off(event: string, listener: (event: TaskUpdateEvent) => void): void {
    this.emitter.off(event, listener);
  }

  /**
   * Remove all listeners
   */
  removeAllListeners(event?: string): void {
    if (event) {
      this.emitter.removeAllListeners(event);
    } else {
      this.emitter.removeAllListeners();
    }
  }

  /**
   * Get the underlying emitter (for advanced usage)
   */
  getEmitter(): EventEmitter2 {
    return this.emitter;
  }
}

export const taskEventsService = new TaskEventsService();