/**
 * Integration Tests for ProgressService with OptimizedProgressService
 * Tests the integration between progress service and optimized progress flow
 * Requirements: 4.1, 4.2, 7.1, 7.2, 7.3, 7.4
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ProgressService } from './progress.service';
import { WebSocketGateway } from './websocket.gateway';
import { WorkerService } from '../queue/worker.service';
import { UploadSessionRepository } from '../repositories/upload-session.repository';
import { OptimizedProgressService } from './optimized-progress.service';
import { UploadStatus } from '../entities/upload-status.enum';
import { EventEmitter } from 'events';

describe('ProgressService Integration with OptimizedProgressService', () => {
  let progressService: ProgressService;
  let mockWebSocketGateway: Partial<WebSocketGateway>;
  let mockWorkerService: any;
  let mockUploadSessionRepository: Partial<UploadSessionRepository>;
  let mockOptimizedProgressService: Partial<OptimizedProgressService>;

  beforeEach(async () => {
    // Create mock WebSocket gateway
    mockWebSocketGateway = {
      emitProgress: jest.fn(),
      emitStatusChange: jest.fn(),
    };

    // Create mock worker service as EventEmitter
    const emitter = new EventEmitter();
    mockWorkerService = emitter;
    // Override 'on' to track calls while preserving EventEmitter functionality
    const originalOn = emitter.on.bind(emitter);
    mockWorkerService.on = jest.fn().mockImplementation((event: string, handler: (...args: any[]) => void) => {
      return originalOn(event, handler);
    });

    // Create mock upload session repository
    mockUploadSessionRepository = {
      findById: jest.fn().mockResolvedValue({
        id: 'test-session',
        totalRows: 100,
        processedRows: 50,
        status: UploadStatus.PROCESSING,
      }),
    };

    // Create mock optimized progress service
    mockOptimizedProgressService = {
      hasSession: jest.fn().mockReturnValue(true),
      forceEmit: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProgressService,
        { provide: WebSocketGateway, useValue: mockWebSocketGateway },
        { provide: WorkerService, useValue: mockWorkerService },
        { provide: UploadSessionRepository, useValue: mockUploadSessionRepository },
        { provide: OptimizedProgressService, useValue: mockOptimizedProgressService },
      ],
    }).compile();

    progressService = module.get<ProgressService>(ProgressService);
    
    // Initialize the service to setup event listeners
    progressService.onModuleInit();
  });

  describe('Event Listeners Setup', () => {
    it('should setup event listeners on module init', () => {
      expect(mockWorkerService.on).toHaveBeenCalledWith('progressUpdate', expect.any(Function));
      expect(mockWorkerService.on).toHaveBeenCalledWith('batchCompleted', expect.any(Function));
      expect(mockWorkerService.on).toHaveBeenCalledWith('sessionCompleted', expect.any(Function));
      expect(mockWorkerService.on).toHaveBeenCalledWith('batchFailed', expect.any(Function));
    });
  });

  describe('Session Completion with Optimized Progress', () => {
    it('should force emit via optimized service on session completion', async () => {
      // Emit session completed event
      mockWorkerService.emit('sessionCompleted', {
        sessionId: 'test-session',
        status: UploadStatus.COMPLETED,
      });

      // Wait for async handler
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockOptimizedProgressService.forceEmit).toHaveBeenCalledWith('test-session');
    });

    it('should emit status change after force emit', async () => {
      mockWorkerService.emit('sessionCompleted', {
        sessionId: 'test-session',
        status: UploadStatus.COMPLETED,
      });

      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockWebSocketGateway.emitStatusChange).toHaveBeenCalledWith(
        'test-session',
        expect.objectContaining({
          sessionId: 'test-session',
          status: UploadStatus.COMPLETED,
        }),
      );
    });

    it('should not force emit if session not in optimized service', async () => {
      (mockOptimizedProgressService.hasSession as jest.Mock).mockReturnValue(false);

      mockWorkerService.emit('sessionCompleted', {
        sessionId: 'test-session',
        status: UploadStatus.COMPLETED,
      });

      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockOptimizedProgressService.forceEmit).not.toHaveBeenCalled();
    });
  });

  describe('Batch Completion', () => {
    it('should emit progress on batch completion', async () => {
      mockWorkerService.emit('batchCompleted', {
        sessionId: 'test-session',
        batchNumber: 1,
        processedCount: 10,
        successCount: 9,
        errorCount: 1,
      });

      await new Promise(resolve => setTimeout(resolve, 10));

      expect(mockWebSocketGateway.emitProgress).toHaveBeenCalledWith(
        'test-session',
        expect.objectContaining({
          sessionId: 'test-session',
        }),
      );
    });
  });

  describe('buildProgressData', () => {
    it('should build correct progress data from session', () => {
      const session = {
        processedRows: 50,
        totalRows: 100,
        status: UploadStatus.PROCESSING,
      };

      const result = progressService.buildProgressData(session);

      expect(result.percentage).toBe(50);
      expect(result.processedRows).toBe(50);
      expect(result.totalRows).toBe(100);
      expect(result.status).toBe(UploadStatus.PROCESSING);
    });

    it('should cap percentage at 100', () => {
      const session = {
        processedRows: 110, // More than total (edge case)
        totalRows: 100,
        status: UploadStatus.COMPLETED,
      };

      const result = progressService.buildProgressData(session);

      expect(result.percentage).toBe(100);
      expect(result.processedRows).toBe(100); // Capped at totalRows
    });

    it('should handle zero totalRows', () => {
      const session = {
        processedRows: 0,
        totalRows: 0,
        status: UploadStatus.PENDING,
      };

      const result = progressService.buildProgressData(session);

      expect(result.percentage).toBe(0);
    });
  });
});
