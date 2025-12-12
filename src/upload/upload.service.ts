/**
 * Upload Service
 * @description Service for handling file upload and processing flow
 * Requirements: 1.1, 1.5, 2.1, 2.2
 */

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { UploadSessionRepository } from '../repositories/upload-session.repository';
import { ImportErrorRepository } from '../repositories/import-error.repository';
import { StreamProcessorService, ProductRecord } from '../stream/stream-processor.service';
import { QueueService } from '../queue/queue.service';
import { UploadStatus } from '../entities/upload-status.enum';
import {
  UploadSessionResponse,
  SessionStatusResponse,
  SessionErrorsResponse,
} from './upload.types';

@Injectable()
export class UploadService {
  private readonly logger = new Logger(UploadService.name);

  constructor(
    private readonly uploadSessionRepository: UploadSessionRepository,
    private readonly importErrorRepository: ImportErrorRepository,
    private readonly streamProcessorService: StreamProcessorService,
    private readonly queueService: QueueService,
  ) {}

  /**
   * Handle file upload and start processing
   * Requirements: 1.1, 1.5, 2.1, 2.2
   */
  async handleFileUpload(file: Express.Multer.File): Promise<UploadSessionResponse> {
    // Create upload session with PENDING status
    const session = await this.uploadSessionRepository.create({
      filename: file.originalname,
      filePath: file.path,
    });

    this.logger.log(`Created upload session: ${session.id} for file: ${file.originalname}`);

    // Start processing file asynchronously
    this.processFileAsync(file.path, session.id).catch((error) => {
      this.logger.error(`Failed to process file for session ${session.id}`, error);
    });

    return {
      sessionId: session.id,
      filename: file.originalname,
      status: session.status,
      message: 'File upload started. Processing in background.',
    };
  }

  /**
   * Process file asynchronously
   * Requirements: 1.1, 1.2, 2.1, 2.2
   */
  private async processFileAsync(filePath: string, sessionId: string): Promise<void> {
    let totalBatches = 0;
    let totalRows = 0;

    // Setup batch event listener
    const batchHandler = async (
      records: ProductRecord[],
      batchNumber: number,
    ) => {
      totalBatches = batchNumber;
      totalRows += records.length;

      // Add batch job to queue
      await this.queueService.addBatchJob(
        sessionId,
        batchNumber,
        records,
        totalBatches,
      );

      this.logger.debug(
        `Queued batch ${batchNumber} with ${records.length} records for session ${sessionId}`,
      );
    };

    // Setup complete event listener
    const completeHandler = async (
      finalTotalRows: number,
      finalTotalBatches: number,
    ) => {
      // Update session with total rows
      await this.uploadSessionRepository.updateTotalRows(sessionId, finalTotalRows);
      await this.uploadSessionRepository.updateStatus(sessionId, UploadStatus.PROCESSING);

      this.logger.log(
        `File processing complete for session ${sessionId}: ${finalTotalRows} rows, ${finalTotalBatches} batches`,
      );
    };

    // Setup error handler
    const errorHandler = async (error: Error) => {
      this.logger.error(`Stream error for session ${sessionId}`, error);
      await this.uploadSessionRepository.updateStatus(sessionId, UploadStatus.FAILED);
    };

    // Register event listeners
    this.streamProcessorService.on('batch', batchHandler);
    this.streamProcessorService.on('complete', completeHandler);
    this.streamProcessorService.on('error', errorHandler);

    try {
      await this.streamProcessorService.processFile(filePath, sessionId);
    } finally {
      // Clean up event listeners
      this.streamProcessorService.off('batch', batchHandler);
      this.streamProcessorService.off('complete', completeHandler);
      this.streamProcessorService.off('error', errorHandler);
    }
  }

  /**
   * Get session status by ID
   * Requirements: 1.5
   */
  async getSessionStatus(sessionId: string): Promise<SessionStatusResponse> {
    const session = await this.uploadSessionRepository.findById(sessionId);

    if (!session) {
      throw new NotFoundException(`Upload session not found: ${sessionId}`);
    }

    // Cap percentage at 100 to avoid display issues
    const rawPercentage =
      session.totalRows > 0
        ? (session.processedRows / session.totalRows) * 100
        : 0;
    const percentage = Math.min(Math.round(rawPercentage), 100);

    return {
      id: session.id,
      filename: session.filename,
      totalRows: session.totalRows,
      processedRows: Math.min(session.processedRows, session.totalRows),
      status: session.status,
      percentage,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    };
  }

  /**
   * Get session errors by session ID
   * Requirements: 2.4
   */
  async getSessionErrors(sessionId: string): Promise<SessionErrorsResponse> {
    // Verify session exists
    const session = await this.uploadSessionRepository.findById(sessionId);

    if (!session) {
      throw new NotFoundException(`Upload session not found: ${sessionId}`);
    }

    const errors = await this.importErrorRepository.findBySessionId(sessionId);

    return {
      sessionId,
      errors: errors.map((error) => ({
        id: error.id,
        rowNumber: error.rowNumber,
        errorMessage: error.errorMessage,
        rawData: error.rawData,
        createdAt: error.createdAt,
      })),
      totalErrors: errors.length,
    };
  }
}
