/**
 * WebSocket Hook
 * Manages WebSocket connection for real-time updates
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import type { WebSocketMessage } from '../types/api';

export type WebSocketStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

interface UseWebSocketOptions {
  projectId?: string;
  workspacePath?: string;
  onMessage?: (message: WebSocketMessage) => void;
  onError?: (error: Event) => void;
  autoConnect?: boolean;
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
}

interface UseWebSocketReturn {
  status: WebSocketStatus;
  send: (message: any) => void;
  subscribe: (projectId?: string, workspacePath?: string) => void;
  unsubscribe: () => void;
  connect: () => void;
  disconnect: () => void;
  lastMessage: WebSocketMessage | null;
}

/**
 * Get WebSocket URL
 */
function getWebSocketUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = window.location.host;
  return `${protocol}//${host}/ws`;
}

/**
 * WebSocket hook for real-time task updates
 */
export function useWebSocket(options: UseWebSocketOptions = {}): UseWebSocketReturn {
  const {
    projectId,
    workspacePath,
    onMessage,
    onError,
    autoConnect = true,
    reconnectInterval = 3000,
    maxReconnectAttempts = 10,
  } = options;

  const [status, setStatus] = useState<WebSocketStatus>('disconnected');
  const [lastMessage, setLastMessage] = useState<WebSocketMessage | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const pingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  /**
   * Connect to WebSocket server
   */
  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return; // Already connected
    }

    if (wsRef.current?.readyState === WebSocket.CONNECTING) {
      return; // Already connecting
    }

    try {
      setStatus('connecting');
      const url = getWebSocketUrl();
      const ws = new WebSocket(url);

      ws.onopen = () => {
        console.log('✅ WebSocket connected');
        setStatus('connected');
        reconnectAttemptsRef.current = 0;

        // Subscribe to project/workspace if provided
        if (projectId || workspacePath) {
          ws.send(
            JSON.stringify({
              type: 'subscribe',
              projectId,
              workspacePath,
            })
          );
        }

        // Start ping interval
        pingIntervalRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 30000); // Ping every 30 seconds
      };

      ws.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);
          setLastMessage(message);

          // Handle pong response
          if (message.type === 'pong') {
            return;
          }

          // Call custom message handler
          if (onMessage) {
            onMessage(message);
          }
        } catch (error) {
          console.error('❌ Error parsing WebSocket message:', error);
        }
      };

      ws.onerror = (error) => {
        console.error('❌ WebSocket error:', error);
        setStatus('error');
        if (onError) {
          onError(error);
        }
      };

      ws.onclose = () => {
        console.log('🔌 WebSocket disconnected');
        setStatus('disconnected');

        // Clear ping interval
        if (pingIntervalRef.current) {
          clearInterval(pingIntervalRef.current);
          pingIntervalRef.current = null;
        }

        // Attempt to reconnect if not manually disconnected
        if (autoConnect && reconnectAttemptsRef.current < maxReconnectAttempts) {
          reconnectAttemptsRef.current += 1;
          console.log(
            `🔄 Attempting to reconnect (${reconnectAttemptsRef.current}/${maxReconnectAttempts})...`
          );

          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, reconnectInterval);
        }
      };

      wsRef.current = ws;
    } catch (error) {
      console.error('❌ Error creating WebSocket connection:', error);
      setStatus('error');
    }
  }, [projectId, workspacePath, onMessage, onError, autoConnect, reconnectInterval, maxReconnectAttempts]);

  /**
   * Disconnect from WebSocket server
   */
  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    setStatus('disconnected');
    reconnectAttemptsRef.current = 0;
  }, []);

  /**
   * Send message to WebSocket server
   */
  const send = useCallback(
    (message: any) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify(message));
      } else {
        console.warn('⚠️  WebSocket is not connected. Message not sent:', message);
      }
    },
    []
  );

  /**
   * Subscribe to project/workspace updates
   */
  const subscribe = useCallback(
    (newProjectId?: string, newWorkspacePath?: string) => {
      send({
        type: 'subscribe',
        projectId: newProjectId || projectId,
        workspacePath: newWorkspacePath || workspacePath,
      });
    },
    [send, projectId, workspacePath]
  );

  /**
   * Unsubscribe from updates
   */
  const unsubscribe = useCallback(() => {
    send({ type: 'unsubscribe' });
  }, [send]);

  // Auto-connect on mount if enabled
  useEffect(() => {
    if (autoConnect) {
      connect();
    }

    return () => {
      disconnect();
    };
  }, [autoConnect, connect, disconnect]);

  // Re-subscribe when projectId or workspacePath changes
  useEffect(() => {
    if (status === 'connected' && (projectId || workspacePath)) {
      subscribe(projectId, workspacePath);
    }
  }, [status, projectId, workspacePath, subscribe]);

  return {
    status,
    send,
    subscribe,
    unsubscribe,
    connect,
    disconnect,
    lastMessage,
  };
}