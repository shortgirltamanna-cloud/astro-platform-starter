import { WebSocketServer, WebSocket } from 'ws';
import { createServer } from 'http';

interface SignalingServerOptions {
  server: ReturnType<typeof createServer>;
  callManager: any;
  logger: any;
}

interface ClientConnection {
  ws: WebSocket;
  callId?: string;
  clientId: string;
  isAlive: boolean;
}

export class SignalingServer {
  private wss: WebSocketServer;
  private clients: Map<string, ClientConnection> = new Map();
  private callManager: any;
  private logger: any;

  constructor(options: SignalingServerOptions) {
    this.callManager = options.callManager;
    this.logger = options.logger;
    
    this.wss = new WebSocketServer({ 
      server: options.server,
      path: '/ws/signaling'
    });

    this.setupWebSocketHandlers();
  }

  private setupWebSocketHandlers(): void {
    this.wss.on('connection', (ws: WebSocket, req) => {
      this.logger.info('New WebSocket connection');
      
      const clientId = this.generateClientId();
      const connection: ClientConnection = {
        ws,
        clientId,
        isAlive: true
      };

      this.clients.set(clientId, connection);

      // Send initial connection acknowledgment
      this.sendToClient(clientId, {
        type: 'connected',
        clientId,
        message: 'Connected to signaling server'
      });

      // Handle incoming messages
      ws.on('message', (data: Buffer) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleMessage(clientId, message);
        } catch (error) {
          this.logger.error({ error }, 'Error parsing WebSocket message');
          this.sendToClient(clientId, {
            type: 'error',
            message: 'Invalid message format'
          });
        }
      });

      // Handle connection close
      ws.on('close', () => {
        this.logger.info({ clientId }, 'WebSocket connection closed');
        this.clients.delete(clientId);
        
        // Notify call manager about disconnection
        if (connection.callId) {
          this.callManager.handleDisconnect(clientId, connection.callId);
        }
      });

      // Handle pong responses for heartbeat
      ws.on('pong', () => {
        connection.isAlive = true;
      });

      // Handle errors
      ws.on('error', (error) => {
        this.logger.error({ error, clientId }, 'WebSocket error');
        this.clients.delete(clientId);
      });
    });

    // Setup heartbeat to detect dead connections
    this.setupHeartbeat();
  }

  private handleMessage(clientId: string, message: any): void {
    const connection = this.clients.get(clientId);
    if (!connection) return;

    this.logger.info({ clientId, type: message.type }, 'Received message');

    switch (message.type) {
      case 'ice-candidate':
        this.handleIceCandidate(clientId, message);
        break;
      
      case 'hangup':
        this.handleHangup(clientId, message);
        break;
      
      case 'transcript':
        this.handleTranscript(clientId, message);
        break;
      
      case 'error':
        this.logger.warn({ clientId, error: message.error }, 'Client reported error');
        break;
      
      default:
        this.logger.warn({ clientId, type: message.type }, 'Unknown message type');
        this.sendToClient(clientId, {
          type: 'error',
          message: `Unknown message type: ${message.type}`
        });
    }
  }

  private handleIceCandidate(clientId: string, message: any): void {
    try {
      const { candidate, callId } = message;
      if (!candidate || !callId) {
        this.sendToClient(clientId, {
          type: 'error',
          message: 'Missing candidate or callId'
        });
        return;
      }

      // Add ICE candidate to the peer connection
      this.callManager.addIceCandidate(callId, candidate, clientId);
      
      this.logger.info({ clientId, callId }, 'ICE candidate added');
    } catch (error) {
      this.logger.error({ error, clientId }, 'Error handling ICE candidate');
      this.sendToClient(clientId, {
        type: 'error',
        message: 'Failed to add ICE candidate'
      });
    }
  }

  private handleHangup(clientId: string, message: any): void {
    try {
      const { callId } = message;
      if (!callId) {
        this.sendToClient(clientId, {
          type: 'error',
          message: 'Missing callId for hangup'
        });
        return;
      }

      this.callManager.endCall(callId, clientId);
      
      this.logger.info({ clientId, callId }, 'Call ended by client');
    } catch (error) {
      this.logger.error({ error, clientId }, 'Error handling hangup');
      this.sendToClient(clientId, {
        type: 'error',
        message: 'Failed to end call'
      });
    }
  }

  private handleTranscript(clientId: string, message: any): void {
    try {
      const { callId, transcript, isFinal } = message;
      if (!callId) {
        this.sendToClient(clientId, {
          type: 'error',
          message: 'Missing callId for transcript'
        });
        return;
      }

      // Forward transcript to the appropriate handlers
      this.callManager.handleTranscript(callId, transcript, isFinal, clientId);
      
      this.logger.info({ clientId, callId, isFinal }, 'Transcript received');
    } catch (error) {
      this.logger.error({ error, clientId }, 'Error handling transcript');
      this.sendToClient(clientId, {
        type: 'error',
        message: 'Failed to process transcript'
      });
    }
  }

  private setupHeartbeat(): void {
    const interval = setInterval(() => {
      this.wss.clients.forEach((ws) => {
        const connection = Array.from(this.clients.values()).find(conn => conn.ws === ws);
        if (connection && !connection.isAlive) {
          this.logger.warn({ clientId: connection.clientId }, 'Terminating dead connection');
          return ws.terminate();
        }

        connection && (connection.isAlive = false);
        ws.ping();
      });
    }, 30000); // 30 seconds

    this.wss.on('close', () => {
      clearInterval(interval);
    });
  }

  public sendToClient(clientId: string, message: any): void {
    const connection = this.clients.get(clientId);
    if (connection && connection.ws.readyState === WebSocket.OPEN) {
      try {
        connection.ws.send(JSON.stringify(message));
      } catch (error) {
        this.logger.error({ error, clientId }, 'Error sending message to client');
        this.clients.delete(clientId);
      }
    }
  }

  public broadcastToCall(callId: string, message: any): void {
    this.clients.forEach((connection, clientId) => {
      if (connection.callId === callId) {
        this.sendToClient(clientId, message);
      }
    });
  }

  public attachCallToClient(clientId: string, callId: string): void {
    const connection = this.clients.get(clientId);
    if (connection) {
      connection.callId = callId;
    }
  }

  public removeClient(clientId: string): void {
    this.clients.delete(clientId);
  }

  private generateClientId(): string {
    return `client_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  public getClientCount(): number {
    return this.clients.size;
  }

  public getActiveCalls(): string[] {
    const activeCalls = new Set<string>();
    this.clients.forEach(connection => {
      if (connection.callId) {
        activeCalls.add(connection.callId);
      }
    });
    return Array.from(activeCalls);
  }
}
