/**
 * Progress Service
 * @description Service to integrate Worker events with WebSocket gateway
 * Uses OptimizedProgressService for batched database updates
 * Requirements: 4.1, 4.2
 */

import { Injectable, OnModuleInit, Logger, Inject, forwardRef } from '@nestjs/common';
import { WebSocketGateway } from './websocket.gateway';
import { WorkerService } from '../queue/worker.service';
import { UploadSessionRepository } from '../repositories/upload-session.repository';
import { OptimizedProgressService } from './optimized-progress.service';
import { ProgressData } from './websocket.types';
import { BatchResult } from '../queue/queue.types';
import { UploadStatus } from '../entities/upload-status.enum';

@Injectable()
export class ProgressService implements OnModuleInit {
  private readonly logger = new Logger(ProgressService.name);

  constructor(
    private readonly webSocketGateway: WebSocketGateway,
    @Inject(forwardRef(() => WorkerService))
    private readonly workerService: WorkerService,
    private readonly uploadSessionRepository: UploadSessionRepository,
    private readonly optimizedProgressService: OptimizedProgressService,
  ) {}

  onModuleInit(): void {
    this.setupEventListeners();
  }

  /**
   * Setup event listeners for Worker events
   * Uses optimized progress service for batched updates
   * Requirements: 4.1, 4.2
   */
  private setupEventListeners(): void {
    // Listen for realtime progress updates - now handled by OptimizedProgressService
    // This event is kept for backward compatibility but progress is managed by optimized service
    this.workerService.on('progressUpdate', async (data: { sessionId: string; processedCount?: number }) => {
      // Progress updates are now handled by OptimizedProgressService in WorkerService
      // This handler is kept for any legacy progress update needs
      this.logger.debug(`Progress update event received for session ${data.sessionId}`);
    });

    // Listen for batch completion events
    this.workerService.on('batchCompleted', async (result: BatchResult) => {
      await this.handleBatchCompleted(result);
    });

    // Listen for session completion events
    this.workerService.on('sessionCompleted', async (data: { sessionId: string; status: UploadStatus }) => {
      await this.handleSessionCompleted(data.sessionId, data.status);
    });

    // Listen for batch failure events
    this.workerService.on('batchFailed', async (data: { sessionId: string; batchNumber: number; error: string }) => {
      await this.handleBatchFailed(data.sessionId, data.batchNumber, data.error);
    });

    this.logger.log('Progress event listeners initialized (using optimized progress service)');
  }

  /**
   * Handle realtime progress update
   * Note: This is now primarily handled by OptimizedProgressService
   * This method is kept for backward compatibility and manual progress queries
   */
  private async handleProgressUpdate(sessionId: string): Promise<void> {
    try {
      const session = await this.uploadSessionRepository.findById(sessionId);
      if (!session) return;

      const rawPercentage = session.totalRows > 0
        ? (session.processedRows / session.totalRows) * 100
        : 0;
      const percentage = Math.min(Math.round(rawPercentage * 10) / 10, 100); // 1 decimal place

      const progressData: ProgressData = {
        sessionId,
        percentage,
        processedRows: Math.min(session.processedRows, session.totalRows),
        totalRows: session.totalRows,
        status: session.status,
      };

      // Use optimized progress service if session is initialized, otherwise emit directly
      if (this.optimizedProgressService.hasSession(sessionId)) {
        // Progress is already being handled by optimized service
        this.logger.debug(`Progress for session ${sessionId} handled by optimized service`);
      } else {
        // Fallback to direct emit for sessions not using optimized flow
        this.webSocketGateway.emitProgress(sessionId, progressData);
      }
    } catch (error) {
      this.logger.error(`Failed to emit progress update for session ${sessionId}`, error);
    }
  }

  /**
   * Handle batch completion and emit progress
   * Requirements: 4.1, 4.2
   * Note: Progress emission is now handled by OptimizedProgressService to avoid
   * race conditions with DB updates. This handler is kept for logging only.
   */
  private async handleBatchCompleted(result: BatchResult): Promise<void> {
    // Progress is now handled by OptimizedProgressService in WorkerService
    // Do NOT emit progress here as it reads from DB which may not be updated yet
    // This prevents progress from jumping backwards
    this.logger.debug(
      `Batch ${result.batchNumber} completed for session ${result.sessionId} (progress handled by optimized service)`,
    );
  }

  /**
   * Handle session completion and emit status change
   * Requirements: 4.3
   */
  private async handleSessionCompleted(sessionId: string, status: UploadStatus): Promise<void> {
    try {
      const session = await this.uploadSessionRepository.findById(sessionId);
      if (!session) {
        this.logger.warn(`Session not found: ${sessionId}`);
        return;
      }

      // Tính percentage thực tế, không hardcode 100
      const rawPercentage = session.totalRows > 0
        ? (session.processedRows / session.totalRows) * 100
        : 100;
      const percentage = Math.min(Math.round(rawPercentage), 100);

      const progressData: ProgressData = {
        sessionId,
        percentage,
        processedRows: Math.min(session.processedRows, session.totalRows),
        totalRows: session.totalRows,
        status,
      };

      // Force emit final progress via optimized service if session exists
      if (this.optimizedProgressService.hasSession(sessionId)) {
        await this.optimizedProgressService.forceEmit(sessionId);
      }

      this.webSocketGateway.emitStatusChange(sessionId, progressData);
      this.logger.log(`Session ${sessionId} completed with status: ${status}`);
    } catch (error) {
      this.logger.error(`Failed to emit status change for session ${sessionId}`, error);
    }
  }

  /**
   * Handle batch failure
   */
  private async handleBatchFailed(
    sessionId: string,
    batchNumber: number,
    error: string,
  ): Promise<void> {
    this.logger.warn(`Batch ${batchNumber} failed for session ${sessionId}: ${error}`);
    // Could emit a failure event to clients if needed
  }

  /**
   * Build progress data from session and batch result
   * Requirements: 4.2
   */
  buildProgressData(
    session: { processedRows: number; totalRows: number; status: UploadStatus },
    result?: BatchResult,
  ): ProgressData {
    // Cap percentage at 100 to avoid display issues
    const rawPercentage = session.totalRows > 0
      ? (session.processedRows / session.totalRows) * 100
      : 0;
    const percentage = Math.min(Math.round(rawPercentage), 100);

    return {
      sessionId: result?.sessionId || '',
      percentage,
      processedRows: Math.min(session.processedRows, session.totalRows),
      totalRows: session.totalRows,
      status: session.status,
      currentBatch: result?.batchNumber,
      totalBatches: undefined,
    };
  }
}
