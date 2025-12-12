/**
 * WebSocket Gateway
 * @description Handles real-time progress updates for upload sessions
 * Requirements: 4.1, 4.3, 4.4
 */

import {
  WebSocketGateway as WSGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Injectable, Logger } from '@nestjs/common';
import { ProgressData, SessionJoinPayload, ClientInfo } from './websocket.types';

@Injectable()
@WSGateway({
  cors: {
    origin: '*',
  },
  namespace: '/upload',
})
export class WebSocketGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(WebSocketGateway.name);
  private readonly clientSessions = new Map<string, ClientInfo>();

  /**
   * Handle new client connection
   * Requirements: 4.4
   */
  handleConnection(client: Socket): void {
    this.logger.log(`Client connected: ${client.id}`);
    this.clientSessions.set(client.id, {
      clientId: client.id,
      sessionId: '',
      connectedAt: new Date(),
    });
  }

  /**
   * Handle client disconnection
   * Requirements: 4.4
   */
  handleDisconnect(client: Socket): void {
    this.logger.log(`Client disconnected: ${client.id}`);
    const clientInfo = this.clientSessions.get(client.id);
    if (clientInfo?.sessionId) {
      client.leave(clientInfo.sessionId);
    }
    this.clientSessions.delete(client.id);
  }

  /**
   * Associate client with an upload session
   * Requirements: 4.4
   */
  @SubscribeMessage('joinSession')
  joinSession(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: SessionJoinPayload,
  ): { success: boolean; sessionId: string } {
    const { sessionId } = payload;
    
    if (!sessionId) {
      this.logger.warn(`Client ${client.id} attempted to join without sessionId`);
      return { success: false, sessionId: '' };
    }

    // Leave previous session if any
    const clientInfo = this.clientSessions.get(client.id);
    if (clientInfo?.sessionId) {
      client.leave(clientInfo.sessionId);
    }

    // Join new session room
    client.join(sessionId);
    this.clientSessions.set(client.id, {
      clientId: client.id,
      sessionId,
      connectedAt: clientInfo?.connectedAt || new Date(),
    });

    this.logger.log(`Client ${client.id} joined session: ${sessionId}`);
    return { success: true, sessionId };
  }

  /**
   * Emit progress update to all clients in a session
   * Requirements: 4.1, 4.2
   */
  emitProgress(sessionId: string, progress: ProgressData): void {
    this.server.to(sessionId).emit('progress', progress);
    this.logger.debug(
      `Progress emitted to session ${sessionId}: ${progress.percentage}%`,
    );
  }

  /**
   * Emit status change to all clients in a session
   * Requirements: 4.3
   */
  emitStatusChange(sessionId: string, progress: ProgressData): void {
    this.server.to(sessionId).emit('statusChange', progress);
    this.logger.log(
      `Status change emitted to session ${sessionId}: ${progress.status}`,
    );
  }

  /**
   * Get connected clients count for a session
   */
  getSessionClientsCount(sessionId: string): number {
    const room = this.server.sockets.adapter.rooms.get(sessionId);
    return room ? room.size : 0;
  }

  /**
   * Get all connected client IDs
   */
  getConnectedClients(): string[] {
    return Array.from(this.clientSessions.keys());
  }

  /**
   * Get client info by client ID
   */
  getClientInfo(clientId: string): ClientInfo | undefined {
    return this.clientSessions.get(clientId);
  }
}
