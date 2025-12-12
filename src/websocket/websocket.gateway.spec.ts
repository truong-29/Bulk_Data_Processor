import { Test, TestingModule } from '@nestjs/testing';
import { WebSocketGateway } from './websocket.gateway';
import { ProgressData } from './websocket.types';
import { UploadStatus } from '../entities/upload-status.enum';
import { Server, Socket } from 'socket.io';

/**
 * Unit tests for WebSocket Gateway
 * Requirements: 4.1, 4.3, 4.4
 */
describe('WebSocketGateway', () => {
  let gateway: WebSocketGateway;
  let mockServer: Partial<Server>;
  let mockSocket: Partial<Socket>;

  beforeEach(async () => {
    // Create mock server
    mockServer = {
      to: jest.fn().mockReturnThis(),
      emit: jest.fn(),
      sockets: {
        adapter: {
          rooms: new Map(),
        },
      } as any,
    };

    // Create mock socket
    mockSocket = {
      id: 'test-client-id',
      join: jest.fn(),
      leave: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [WebSocketGateway],
    }).compile();

    gateway = module.get<WebSocketGateway>(WebSocketGateway);
    gateway.server = mockServer as Server;
  });

  describe('handleConnection', () => {
    it('should register client on connection', () => {
      gateway.handleConnection(mockSocket as Socket);

      const clients = gateway.getConnectedClients();
      expect(clients).toContain('test-client-id');
    });

    it('should store client info with empty sessionId initially', () => {
      gateway.handleConnection(mockSocket as Socket);

      const clientInfo = gateway.getClientInfo('test-client-id');
      expect(clientInfo).toBeDefined();
      expect(clientInfo?.clientId).toBe('test-client-id');
      expect(clientInfo?.sessionId).toBe('');
      expect(clientInfo?.connectedAt).toBeInstanceOf(Date);
    });
  });

  describe('handleDisconnect', () => {
    it('should remove client on disconnection', () => {
      gateway.handleConnection(mockSocket as Socket);
      gateway.handleDisconnect(mockSocket as Socket);

      const clients = gateway.getConnectedClients();
      expect(clients).not.toContain('test-client-id');
    });

    it('should leave session room on disconnection if joined', () => {
      gateway.handleConnection(mockSocket as Socket);
      gateway.joinSession(mockSocket as Socket, { sessionId: 'session-123' });
      gateway.handleDisconnect(mockSocket as Socket);

      expect(mockSocket.leave).toHaveBeenCalledWith('session-123');
    });

    it('should not throw if client was not registered', () => {
      expect(() => {
        gateway.handleDisconnect(mockSocket as Socket);
      }).not.toThrow();
    });
  });

  describe('joinSession', () => {
    beforeEach(() => {
      gateway.handleConnection(mockSocket as Socket);
    });

    it('should join client to session room', () => {
      const result = gateway.joinSession(mockSocket as Socket, {
        sessionId: 'session-123',
      });

      expect(result.success).toBe(true);
      expect(result.sessionId).toBe('session-123');
      expect(mockSocket.join).toHaveBeenCalledWith('session-123');
    });

    it('should update client info with sessionId', () => {
      gateway.joinSession(mockSocket as Socket, { sessionId: 'session-123' });

      const clientInfo = gateway.getClientInfo('test-client-id');
      expect(clientInfo?.sessionId).toBe('session-123');
    });

    it('should leave previous session when joining new one', () => {
      gateway.joinSession(mockSocket as Socket, { sessionId: 'session-123' });
      gateway.joinSession(mockSocket as Socket, { sessionId: 'session-456' });

      expect(mockSocket.leave).toHaveBeenCalledWith('session-123');
      expect(mockSocket.join).toHaveBeenCalledWith('session-456');
    });

    it('should return failure for empty sessionId', () => {
      const result = gateway.joinSession(mockSocket as Socket, { sessionId: '' });

      expect(result.success).toBe(false);
      expect(result.sessionId).toBe('');
      expect(mockSocket.join).not.toHaveBeenCalled();
    });
  });

  describe('emitProgress', () => {
    const progressData: ProgressData = {
      sessionId: 'session-123',
      percentage: 50,
      processedRows: 500,
      totalRows: 1000,
      status: UploadStatus.PROCESSING,
      currentBatch: 5,
      totalBatches: 10,
    };

    it('should emit progress event to session room', () => {
      gateway.emitProgress('session-123', progressData);

      expect(mockServer.to).toHaveBeenCalledWith('session-123');
      expect(mockServer.emit).toHaveBeenCalledWith('progress', progressData);
    });

    it('should include all progress data fields', () => {
      gateway.emitProgress('session-123', progressData);

      const emittedData = (mockServer.emit as jest.Mock).mock.calls[0][1];
      expect(emittedData.sessionId).toBe('session-123');
      expect(emittedData.percentage).toBe(50);
      expect(emittedData.processedRows).toBe(500);
      expect(emittedData.totalRows).toBe(1000);
      expect(emittedData.status).toBe(UploadStatus.PROCESSING);
    });
  });

  describe('emitStatusChange', () => {
    const statusData: ProgressData = {
      sessionId: 'session-123',
      percentage: 100,
      processedRows: 1000,
      totalRows: 1000,
      status: UploadStatus.COMPLETED,
    };

    it('should emit statusChange event to session room', () => {
      gateway.emitStatusChange('session-123', statusData);

      expect(mockServer.to).toHaveBeenCalledWith('session-123');
      expect(mockServer.emit).toHaveBeenCalledWith('statusChange', statusData);
    });
  });

  describe('getSessionClientsCount', () => {
    it('should return 0 for non-existent session', () => {
      const count = gateway.getSessionClientsCount('non-existent');
      expect(count).toBe(0);
    });

    it('should return correct count for session with clients', () => {
      // Setup mock room with clients
      const roomSet = new Set(['client-1', 'client-2', 'client-3']);
      (mockServer.sockets!.adapter.rooms as Map<string, Set<string>>).set(
        'session-123',
        roomSet,
      );

      const count = gateway.getSessionClientsCount('session-123');
      expect(count).toBe(3);
    });
  });
});
