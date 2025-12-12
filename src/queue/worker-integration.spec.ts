/**
 * Integration Tests for WorkerService with OptimizedProgressService
 * Tests the integration between worker processing and optimized progress updates
 * Requirements: 7.1, 7.2, 7.3, 7.4
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { WorkerService } from './worker.service';
import { ValidationService } from '../validation/validation.service';
import { ProductRepository } from '../repositories/product.repository';
import { ImportErrorRepository } from '../repositories/import-error.repository';
import { UploadSessionRepository } from '../repositories/upload-session.repository';
import { OptimizedProgressService } from '../websocket/optimized-progress.service';
import { UploadStatus } from '../entities/upload-status.enum';
import { BatchJobData } from './queue.types';
import { Job } from 'bullmq';

describe('WorkerService Integration with OptimizedProgressService', () => {
  let workerService: WorkerService;
  let mockOptimizedProgressService: Partial<OptimizedProgressService>;
  let mockUploadSessionRepository: Partial<UploadSessionRepository>;
  let mockProductRepository: Partial<ProductRepository>;
  let mockImportErrorRepository: Partial<ImportErrorRepository>;
  let mockValidationService: Partial<ValidationService>;
  let mockConfigService: Partial<ConfigService>;

  beforeEach(async () => {
    // Create mock services
    mockOptimizedProgressService = {
      initSession: jest.fn(),
      handleProgressUpdate: jest.fn(),
      finalizeSession: jest.fn().mockResolvedValue({
        sessionId: 'test-session',
        totalRows: 100,
        webSocketMessagesEmitted: 10,
        databaseUpdatesPerformed: 5,
        compressionRatio: 10,
        processingTimeMs: 1000,
      }),
      hasSession: jest.fn().mockReturnValue(false),
    };

    mockUploadSessionRepository = {
      findById: jest.fn().mockResolvedValue({
        id: 'test-session',
        totalRows: 100,
        processedRows: 0,
        status: UploadStatus.PROCESSING,
      }),
      incrementProcessedRows: jest.fn().mockResolvedValue(undefined),
      updateStatus: jest.fn().mockResolvedValue(undefined),
    };

    mockProductRepository = {
      bulkInsert: jest.fn().mockResolvedValue(undefined),
    };

    mockImportErrorRepository = {
      bulkCreate: jest.fn().mockResolvedValue(undefined),
    };

    mockValidationService = {
      validateRecord: jest.fn().mockReturnValue({ isValid: true, errors: [] }),
    };

    mockConfigService = {
      get: jest.fn().mockImplementation((key: string, defaultValue: any) => defaultValue),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WorkerService,
        { provide: ConfigService, useValue: mockConfigService },
        { provide: ValidationService, useValue: mockValidationService },
        { provide: ProductRepository, useValue: mockProductRepository },
        { provide: ImportErrorRepository, useValue: mockImportErrorRepository },
        { provide: UploadSessionRepository, useValue: mockUploadSessionRepository },
        { provide: OptimizedProgressService, useValue: mockOptimizedProgressService },
      ],
    }).compile();

    workerService = module.get<WorkerService>(WorkerService);
  });

  describe('processBatch with OptimizedProgressService', () => {
    const createMockJob = (data: BatchJobData): Partial<Job<BatchJobData>> => ({
      data,
      id: 'test-job-id',
    });

    it('should initialize optimized progress session on first batch', async () => {
      const jobData: BatchJobData = {
        sessionId: 'test-session',
        batchNumber: 1,
        totalBatches: 5,
        records: [
          { rowNumber: 1, name: 'Test', email: 'test@test.com', price: 10, category: 'A' },
        ],
        totalRows: 100,
      };

      await workerService.processBatch(createMockJob(jobData) as Job<BatchJobData>);

      expect(mockOptimizedProgressService.initSession).toHaveBeenCalledWith('test-session', 100);
    });

    it('should not re-initialize session on subsequent batches', async () => {
      const jobData1: BatchJobData = {
        sessionId: 'test-session',
        batchNumber: 1,
        totalBatches: 5,
        records: [
          { rowNumber: 1, name: 'Test', email: 'test@test.com', price: 10, category: 'A' },
        ],
        totalRows: 100,
      };

      const jobData2: BatchJobData = {
        sessionId: 'test-session',
        batchNumber: 2,
        totalBatches: 5,
        records: [
          { rowNumber: 2, name: 'Test2', email: 'test2@test.com', price: 20, category: 'B' },
        ],
        totalRows: 100,
      };

      await workerService.processBatch(createMockJob(jobData1) as Job<BatchJobData>);
      await workerService.processBatch(createMockJob(jobData2) as Job<BatchJobData>);

      // Should only be called once for the first batch
      expect(mockOptimizedProgressService.initSession).toHaveBeenCalledTimes(1);
    });

    it('should call handleProgressUpdate for each record processed', async () => {
      const jobData: BatchJobData = {
        sessionId: 'test-session',
        batchNumber: 1,
        totalBatches: 1,
        records: [
          { rowNumber: 1, name: 'Test1', email: 'test1@test.com', price: 10, category: 'A' },
          { rowNumber: 2, name: 'Test2', email: 'test2@test.com', price: 20, category: 'B' },
          { rowNumber: 3, name: 'Test3', email: 'test3@test.com', price: 30, category: 'C' },
        ],
        totalRows: 3,
      };

      await workerService.processBatch(createMockJob(jobData) as Job<BatchJobData>);

      // Should be called for each record
      expect(mockOptimizedProgressService.handleProgressUpdate).toHaveBeenCalledTimes(3);
    });

    it('should pass correct processedRows to handleProgressUpdate', async () => {
      (mockUploadSessionRepository.findById as jest.Mock).mockResolvedValue({
        id: 'test-session',
        totalRows: 10,
        processedRows: 5, // Already processed 5 rows
        status: UploadStatus.PROCESSING,
      });

      const jobData: BatchJobData = {
        sessionId: 'test-session',
        batchNumber: 2,
        totalBatches: 2,
        records: [
          { rowNumber: 6, name: 'Test6', email: 'test6@test.com', price: 60, category: 'F' },
          { rowNumber: 7, name: 'Test7', email: 'test7@test.com', price: 70, category: 'G' },
        ],
        totalRows: 10,
      };

      await workerService.processBatch(createMockJob(jobData) as Job<BatchJobData>);

      // Should be called with cumulative processed rows
      expect(mockOptimizedProgressService.handleProgressUpdate).toHaveBeenCalledWith('test-session', 6);
      expect(mockOptimizedProgressService.handleProgressUpdate).toHaveBeenCalledWith('test-session', 7);
    });

    it('should get totalRows from session if not in job data', async () => {
      (mockUploadSessionRepository.findById as jest.Mock).mockResolvedValue({
        id: 'test-session',
        totalRows: 50,
        processedRows: 0,
        status: UploadStatus.PROCESSING,
      });

      const jobData: BatchJobData = {
        sessionId: 'test-session',
        batchNumber: 1,
        totalBatches: 1,
        records: [
          { rowNumber: 1, name: 'Test', email: 'test@test.com', price: 10, category: 'A' },
        ],
        // No totalRows in job data
      };

      await workerService.processBatch(createMockJob(jobData) as Job<BatchJobData>);

      // Should initialize with totalRows from session
      expect(mockOptimizedProgressService.initSession).toHaveBeenCalledWith('test-session', 50);
    });

    it('should emit progressUpdate event for backward compatibility', async () => {
      const progressUpdateHandler = jest.fn();
      workerService.on('progressUpdate', progressUpdateHandler);

      const jobData: BatchJobData = {
        sessionId: 'test-session',
        batchNumber: 1,
        totalBatches: 1,
        records: [
          { rowNumber: 1, name: 'Test', email: 'test@test.com', price: 10, category: 'A' },
        ],
        totalRows: 1,
      };

      await workerService.processBatch(createMockJob(jobData) as Job<BatchJobData>);

      expect(progressUpdateHandler).toHaveBeenCalledWith({
        sessionId: 'test-session',
        processedCount: 1,
      });
    });

    it('should return correct batch result', async () => {
      const jobData: BatchJobData = {
        sessionId: 'test-session',
        batchNumber: 3,
        totalBatches: 5,
        records: [
          { rowNumber: 1, name: 'Test1', email: 'test1@test.com', price: 10, category: 'A' },
          { rowNumber: 2, name: 'Test2', email: 'test2@test.com', price: 20, category: 'B' },
        ],
        totalRows: 10,
      };

      const result = await workerService.processBatch(createMockJob(jobData) as Job<BatchJobData>);

      expect(result).toEqual({
        sessionId: 'test-session',
        batchNumber: 3,
        processedCount: 2,
        successCount: 2,
        errorCount: 0,
      });
    });
  });
});
