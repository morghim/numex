/**
 * WebSocket Service
 * Manages WebSocket connections for real-time task status updates
 */

import { WebSocketServer, WebSocket } from 'ws';
import { Server as HTTPServer } from 'http';
import { taskEventsService, TaskUpdateEvent } from './task-events.service.js';
import { config } from '../config/index.js';

interface ClientConnection {
  ws: WebSocket;
  id: string;
  projectId?: string;
  workspacePath?: string;
  connectedAt: Date;
  lastPing: Date;
}

export class WebSocketService {
  private wss: WebSocketServer | null = null;
  private clients: Map<string, ClientConnection> = new Map();
  private pingInterval: NodeJS.Timeout | null = null;
  private reconnectTimeout = 30000; // 30 seconds

  /**
   * Initialize WebSocket server
   */
  initialize(server: HTTPServer): void {
    if (this.wss) {
      console.warn('⚠️  WebSocket server already initialized');
      return;
    }

    this.wss = new WebSocketServer({
      server,
      path: '/ws',
      perMessageDeflate: false,
    });

    this.wss.on('connection', (ws: WebSocket) => {
      this.handleConnection(ws);
    });

    // Start ping interval to keep connections alive
    this.startPingInterval();

    // Subscribe to task events
    taskEventsService.onAny((event: TaskUpdateEvent) => {
      this.broadcastTaskUpdate(event);
    });

    console.log('✅ WebSocket server initialized on /ws');
  }

  /**
   * Handle new WebSocket connection
   */
  private handleConnection(ws: WebSocket): void {
    const clientId = `client-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
    const client: ClientConnection = {
      ws,
      id: clientId,
      connectedAt: new Date(),
      lastPing: new Date(),
    };

    this.clients.set(clientId, client);
    console.log(`🔌 WebSocket client connected: ${clientId} (total: ${this.clients.size})`);

    // Send welcome message
    this.send(clientId, {
      type: 'connected',
      clientId,
      timestamp: new Date().toISOString(),
    });

    // Handle messages from client
    ws.on('message', (data: Buffer) => {
      try {
        const message = JSON.parse(data.toString());
        this.handleMessage(clientId, message);
      } catch (error) {
        console.error(`❌ Error parsing WebSocket message from ${clientId}:`, error);
        this.sendError(clientId, 'Invalid message format');
      }
    });

    // Handle client disconnect
    ws.on('close', () => {
      this.clients.delete(clientId);
      console.log(`🔌 WebSocket client disconnected: ${clientId} (remaining: ${this.clients.size})`);
    });

    // Handle errors
    ws.on('error', (error) => {
      console.error(`❌ WebSocket error for ${clientId}:`, error);
      this.clients.delete(clientId);
    });

    // Handle pong response
    ws.on('pong', () => {
      const client = this.clients.get(clientId);
      if (client) {
        client.lastPing = new Date();
      }
    });
  }

  /**
   * Handle incoming messages from clients
   */
  private handleMessage(clientId: string, message: any): void {
    const client = this.clients.get(clientId);
    if (!client) {
      return;
    }

    switch (message.type) {
      case 'subscribe':
        // Client wants to subscribe to specific project/workspace
        if (message.projectId) {
          client.projectId = message.projectId;
        }
        if (message.workspacePath) {
          client.workspacePath = message.workspacePath;
        }
        this.send(clientId, {
          type: 'subscribed',
          projectId: client.projectId,
          workspacePath: client.workspacePath,
        });
        break;

      case 'unsubscribe':
        client.projectId = undefined;
        client.workspacePath = undefined;
        this.send(clientId, {
          type: 'unsubscribed',
        });
        break;

      case 'ping':
        this.send(clientId, {
          type: 'pong',
          timestamp: new Date().toISOString(),
        });
        break;

      default:
        console.warn(`⚠️  Unknown message type from ${clientId}:`, message.type);
    }
  }

  /**
   * Broadcast task update to relevant clients
   */
  private broadcastTaskUpdate(event: TaskUpdateEvent): void {
    const message = {
      type: 'task.update',
      event,
      timestamp: new Date().toISOString(),
    };

    let broadcastCount = 0;

    for (const [clientId, client] of this.clients.entries()) {
      // Check if client should receive this update
      if (this.shouldReceiveUpdate(client, event)) {
        try {
          if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.send(JSON.stringify(message));
            broadcastCount++;
          }
        } catch (error) {
          console.error(`❌ Error sending message to ${clientId}:`, error);
          // Remove client if send fails
          this.clients.delete(clientId);
        }
      }
    }

    if (broadcastCount > 0) {
      console.log(`📡 Broadcasted task update to ${broadcastCount} client(s)`);
    }
  }

  /**
   * Check if client should receive this update
   */
  private shouldReceiveUpdate(client: ClientConnection, event: TaskUpdateEvent): boolean {
    // If client hasn't subscribed to anything, send all updates
    if (!client.projectId && !client.workspacePath) {
      return true;
    }

    // Check project match
    if (client.projectId && event.projectId !== client.projectId) {
      return false;
    }

    // Check workspace match
    if (client.workspacePath && event.workspacePath !== client.workspacePath) {
      return false;
    }

    return true;
  }

  /**
   * Send message to specific client
   */
  private send(clientId: string, message: any): void {
    const client = this.clients.get(clientId);
    if (!client || client.ws.readyState !== WebSocket.OPEN) {
      return;
    }

    try {
      client.ws.send(JSON.stringify(message));
    } catch (error) {
      console.error(`❌ Error sending message to ${clientId}:`, error);
      this.clients.delete(clientId);
    }
  }

  /**
   * Send error message to client
   */
  private sendError(clientId: string, error: string): void {
    this.send(clientId, {
      type: 'error',
      error,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Start ping interval to keep connections alive
   */
  private startPingInterval(): void {
    this.pingInterval = setInterval(() => {
      const now = new Date();
      const timeout = this.reconnectTimeout;

      for (const [clientId, client] of this.clients.entries()) {
        // Check if client hasn't responded to ping
        if (now.getTime() - client.lastPing.getTime() > timeout) {
          console.log(`⏱️  Client ${clientId} timed out, closing connection`);
          client.ws.terminate();
          this.clients.delete(clientId);
          continue;
        }

        // Send ping
        if (client.ws.readyState === WebSocket.OPEN) {
          try {
            client.ws.ping();
          } catch (error) {
            console.error(`❌ Error pinging ${clientId}:`, error);
            this.clients.delete(clientId);
          }
        }
      }
    }, 30000); // Ping every 30 seconds
  }

  /**
   * Get connection statistics
   */
  getStats(): {
    totalConnections: number;
    connections: Array<{
      id: string;
      projectId?: string;
      workspacePath?: string;
      connectedAt: string;
    }>;
  } {
    return {
      totalConnections: this.clients.size,
      connections: Array.from(this.clients.values()).map((client) => ({
        id: client.id,
        projectId: client.projectId,
        workspacePath: client.workspacePath,
        connectedAt: client.connectedAt.toISOString(),
      })),
    };
  }

  /**
   * Close WebSocket server
   */
  close(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }

    if (this.wss) {
      this.wss.close(() => {
        console.log('✅ WebSocket server closed');
      });
      this.wss = null;
    }

    // Close all client connections
    for (const client of this.clients.values()) {
      client.ws.close();
    }
    this.clients.clear();
  }
}

export const webSocketService = new WebSocketService();