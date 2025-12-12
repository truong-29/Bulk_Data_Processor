import { Injectable, OnModuleInit, OnModuleDestroy, Logger, Inject, forwardRef } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Worker, Job } from 'bullmq';
import { EventEmitter } from 'events';
import * as fs from 'fs';
import { QUEUE_NAME, WORKER_CONCURRENCY } from './queue.constants';
import { BatchJobData, BatchResult } from './queue.types';
import { ValidationService } from '../validation/validation.service';
import { ProductRepository, CreateProductDto } from '../repositories/product.repository';
import { ImportErrorRepository, CreateImportErrorDto } from '../repositories/import-error.repository';
import { UploadSessionRepository } from '../repositories/upload-session.repository';
import { UploadStatus } from '../entities/upload-status.enum';
import { OptimizedProgressService } from '../websocket/optimized-progress.service';

/**
 * WorkerService (Consumer)
 * @description Service for processing batch jobs from the Redis queue
 * Requirements: 2.3, 2.4, 2.5
 */
@Injectable()
export class WorkerService extends EventEmitter implements OnModuleInit, OnModuleDestroy {
  private worker: Worker<BatchJobData, BatchResult>;
  private readonly logger = new Logger(WorkerService.name);
  private sessionBatchCounts: Map<string, { completed: number; failed: number; total: number }> = new Map();
  private initializedSessions: Set<string> = new Set();

  constructor(
    private readonly configService: ConfigService,
    private readonly validationService: ValidationService,
    private readonly productRepository: ProductRepository,
    private readonly importErrorRepository: ImportErrorRepository,
    private readonly uploadSessionRepository: UploadSessionRepository,
    @Inject(forwardRef(() => OptimizedProgressService))
    private readonly optimizedProgressService: OptimizedProgressService,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    const redisHost = this.configService.get<string>('redis.host', 'localhost');
    const redisPort = this.configService.get<number>('redis.port', 6379);

    this.worker = new Worker<BatchJobData, BatchResult>(
      QUEUE_NAME,
      async (job: Job<BatchJobData>) => this.processBatch(job),
      {
        connection: {
          host: redisHost,
          port: redisPort,
          maxRetriesPerRequest: null,
          enableReadyCheck: false,
        },
        concurrency: WORKER_CONCURRENCY,
      },
    );

    this.worker.on('completed', (job: Job<BatchJobData>, result: BatchResult) => {
      this.handleJobCompleted(job, result);
    });

    this.worker.on('failed', (job: Job<BatchJobData> | undefined, error: Error) => {
      this.handleJobFailed(job, error);
    });
  }


  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
    }
  }

  /**
   * Process a batch job
   * Requirements: 2.3, 2.4, 2.5, 7.1, 7.2, 7.3, 7.4
   */
  async processBatch(job: Job<BatchJobData>): Promise<BatchResult> {
    const { sessionId, batchNumber, records, totalBatches, totalRows: jobTotalRows } = job.data;
    this.logger.log(`Processing batch ${batchNumber}/${totalBatches} for session ${sessionId}`);

    // Get session to check totalRows (may be updated after file streaming completes)
    const sessionData = await this.uploadSessionRepository.findById(sessionId);
    const totalRows = sessionData?.totalRows || jobTotalRows || 0;

    // Initialize optimized progress session on first batch (Requirements: 7.1)
    if (!this.initializedSessions.has(sessionId)) {
      // Initialize with current known totalRows (may be 0 initially)
      this.optimizedProgressService.initSession(sessionId, totalRows);
      this.initializedSessions.add(sessionId);
      this.logger.log(`Initialized optimized progress for session ${sessionId} with ${totalRows} rows`);
    } else if (totalRows > 0) {
      // Update totalRows if it changed (file streaming completed)
      this.optimizedProgressService.updateSessionTotalRows(sessionId, totalRows);
    }

    // Initialize or update session tracking
    // totalBatches từ job có thể tăng dần khi file đang được đọc
    const existingCounts = this.sessionBatchCounts.get(sessionId);
    if (!existingCounts) {
      this.sessionBatchCounts.set(sessionId, { completed: 0, failed: 0, total: totalBatches });
    } else if (totalBatches > existingCounts.total) {
      // Cập nhật total nếu batch mới có totalBatches lớn hơn
      existingCounts.total = totalBatches;
    }

    const validRecords: CreateProductDto[] = [];
    const errors: CreateImportErrorDto[] = [];

    // Validate each record in the batch (Requirements: 2.3, 5.4)
    for (const record of records) {
      const validationResult = this.validationService.validateRecord(record);

      if (validationResult.isValid) {
        validRecords.push({
          sessionId,
          name: record.name,
          email: record.email,
          price: typeof record.price === 'string' ? parseFloat(record.price) : record.price,
          category: record.category,
          rawData: record,
        });
      } else {
        // Log error for invalid record (Requirements: 2.4)
        errors.push({
          sessionId,
          rowNumber: record.rowNumber,
          errorMessage: validationResult.errors.map((e) => e.message).join('; '),
          rawData: record,
        });
      }
    }

    // Bulk insert valid records (Requirements: 2.5)
    if (validRecords.length > 0) {
      await this.productRepository.bulkInsert(validRecords);
    }

    // Bulk create error records
    if (errors.length > 0) {
      await this.importErrorRepository.bulkCreate(errors);
    }

    // Use optimized progress service instead of per-row updates (Requirements: 7.1, 7.2, 7.3, 7.4)
    // Only emit progress if totalRows is known (> 0), otherwise percentage would be meaningless
    if (totalRows > 0) {
      // Increment progress atomically to avoid race condition with concurrent batches
      this.optimizedProgressService.incrementProgress(sessionId, records.length);
    }

    // Emit legacy event for backward compatibility
    this.emit('progressUpdate', { sessionId, processedCount: records.length });

    const result: BatchResult = {
      sessionId,
      batchNumber,
      processedCount: records.length,
      successCount: validRecords.length,
      errorCount: errors.length,
    };

    return result;
  }


  /**
   * Handle job completion
   */
  private async handleJobCompleted(job: Job<BatchJobData>, result: BatchResult): Promise<void> {
    const { sessionId, totalBatches } = job.data;
    this.logger.log(`Batch ${result.batchNumber} completed for session ${sessionId}`);

    // Track completed batches
    const counts = this.sessionBatchCounts.get(sessionId);
    if (counts) {
      counts.completed++;
      counts.total = Math.max(counts.total, totalBatches);
    }

    // Emit progress event for WebSocket
    this.emit('batchCompleted', result);

    // Check if session is complete by comparing completed batches with total batches
    await this.checkSessionCompletion(sessionId);
  }

  /**
   * Handle job failure
   */
  private async handleJobFailed(job: Job<BatchJobData> | undefined, error: Error): Promise<void> {
    if (!job) {
      this.logger.error('Job failed but job reference is undefined', error.stack);
      return;
    }

    const { sessionId, batchNumber } = job.data;
    this.logger.error(`Batch ${batchNumber} failed for session ${sessionId}: ${error.message}`);

    // Emit failure event
    this.emit('batchFailed', { sessionId, batchNumber, error: error.message });

    // Check if session is complete
    await this.checkSessionCompletion(sessionId);
  }

  /**
   * Check if session is complete by comparing completed batches with total batches
   * Requirements: 3.4, 3.5, 7.1, 7.2, 7.3, 7.4
   */
  private async checkSessionCompletion(sessionId: string): Promise<void> {
    const counts = this.sessionBatchCounts.get(sessionId);
    if (!counts) {
      return;
    }

    const session = await this.uploadSessionRepository.findById(sessionId);
    if (!session) {
      this.logger.warn(`Session not found for completion check: ${sessionId}`);
      return;
    }

    // Calculate expected total batches from totalRows (when file streaming is complete)
    // This is more reliable than totalBatches from job data which increases during streaming
    const batchSize = 100; // Same as stream-processor.service.ts
    const expectedTotalBatches = session.totalRows > 0 
      ? Math.ceil(session.totalRows / batchSize) 
      : counts.total;

    // Check if all batches are completed
    if (counts.completed < expectedTotalBatches) {
      return;
    }

    // Chỉ finalize khi:
    // 1. totalRows > 0 (file đã được đọc xong)
    // 2. All batches completed
    // 3. Status vẫn là PROCESSING (chưa finalize)
    if (session.totalRows > 0 && session.status === UploadStatus.PROCESSING) {
      const status = UploadStatus.COMPLETED;
      
      // Finalize optimized progress session first (flushes DB updates)
      if (this.initializedSessions.has(sessionId)) {
        await this.optimizedProgressService.finalizeSession(sessionId);
        this.initializedSessions.delete(sessionId);
      }

      await this.uploadSessionRepository.updateStatus(sessionId, status);
      this.sessionBatchCounts.delete(sessionId);

      // Delete uploaded file after processing complete
      if (session.filePath) {
        this.deleteUploadedFile(session.filePath);
      }

      this.logger.log(`Session ${sessionId} finalized with status: ${status} (${counts.completed}/${counts.total} batches)`);
      this.emit('sessionCompleted', { sessionId, status });
    }
  }

  /**
   * Delete uploaded file after processing
   */
  private deleteUploadedFile(filePath: string): void {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        this.logger.log(`Deleted uploaded file: ${filePath}`);
      }
    } catch (error) {
      this.logger.warn(`Failed to delete uploaded file ${filePath}: ${(error as Error).message}`);
    }
  }

  /**
   * Get the underlying worker instance (for testing)
   */
  getWorker(): Worker<BatchJobData, BatchResult> {
    return this.worker;
  }
}
