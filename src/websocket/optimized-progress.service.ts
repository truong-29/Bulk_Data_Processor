/**
 * Optimized Progress Service
 * @description Coordinates all optimization strategies for progress updates
 * Implements hybrid strategy: adaptive interval + time throttling + percentage threshold
 * Requirements: 7.1, 7.2, 7.3, 7.4, 8.1, 8.2, 8.3, 8.4
 */

import { Injectable, Logger } from '@nestjs/common';
import { AdaptiveIntervalService } from './adaptive-interval.service';
import { ThrottlerService } from './throttler.service';
import { PercentageThresholdService } from './percentage-threshold.service';
import { DbBatchUpdaterService } from './db-batch-updater.service';
import { WebSocketGateway } from './websocket.gateway';
import { ProgressData } from './websocket.types';
import {
  ProgressOptimizationConfig,
  DEFAULT_CONFIG,
  mergeConfig,
  loadConfigFromEnv,
} from './progress-optimization.config';
import { UploadStatus } from '../entities/upload-status.enum';

/**
 * Session optimization state
 */
export interface SessionOptimizationState {
  sessionId: string;
  totalRows: number;
  updateInterval: number;
  lastProcessedRows: number;
  lastEmittedPercentage: number;
  webSocketMessagesEmitted: number;
  startTime: number;
}

/**
 * Progress metrics returned after session finalization
 */
export interface ProgressMetrics {
  sessionId: string;
  totalRows: number;
  webSocketMessagesEmitted: number;
  databaseUpdatesPerformed: number;
  compressionRatio: number;
  processingTimeMs: number;
}

/**
 * Decision result for progress update
 */
export interface ProgressDecision {
  shouldEmitWebSocket: boolean;
  blockedBy: ('interval' | 'throttle' | 'threshold')[];
  progressData: ProgressData;
}

@Injectable()
export class OptimizedProgressService {
  private readonly logger = new Logger(OptimizedProgressService.name);
  private config: ProgressOptimizationConfig;
  private readonly sessionStates = new Map<string, SessionOptimizationState>();

  constructor(
    private readonly adaptiveIntervalService: AdaptiveIntervalService,
    private readonly throttlerService: ThrottlerService,
    private readonly percentageThresholdService: PercentageThresholdService,
    private readonly dbBatchUpdaterService: DbBatchUpdaterService,
    private readonly webSocketGateway: WebSocketGateway,
  ) {
    // Load config from environment on initialization
    this.config = loadConfigFromEnv();
    this.syncConfigToServices();
  }


  /**
   * Sync configuration to all sub-services
   */
  private syncConfigToServices(): void {
    this.adaptiveIntervalService.updateConfig(this.config);
    this.throttlerService.updateConfig(this.config);
    this.percentageThresholdService.updateConfig(this.config);
    this.dbBatchUpdaterService.updateConfig(this.config);
  }

  /**
   * Get current configuration
   * Requirements: 6.1
   */
  getConfig(): ProgressOptimizationConfig {
    return { ...this.config };
  }

  /**
   * Update configuration (hot reload support)
   * Requirements: 6.2, 6.3, 6.4
   * @param config Partial configuration to merge with current
   */
  updateConfig(config: Partial<ProgressOptimizationConfig>): void {
    this.config = mergeConfig(config, this.config);
    this.syncConfigToServices();
    this.logger.log('Configuration updated (hot reload)');
  }

  /**
   * Initialize optimization for a session
   * Should be called when processing starts
   * Requirements: 1.4, 7.1
   * @param sessionId Session identifier
   * @param totalRows Total number of rows to process
   */
  initSession(sessionId: string, totalRows: number): void {
    const updateInterval = this.adaptiveIntervalService.calculateInterval(totalRows);
    
    const state: SessionOptimizationState = {
      sessionId,
      totalRows,
      updateInterval,
      lastProcessedRows: 0,
      lastEmittedPercentage: 0,
      webSocketMessagesEmitted: 0,
      startTime: Date.now(),
    };

    this.sessionStates.set(sessionId, state);
    
    // Start database batch timer
    this.dbBatchUpdaterService.startBatchTimer(sessionId);

    this.logger.log(
      `Session ${sessionId} initialized: totalRows=${totalRows}, interval=${updateInterval}`
    );
  }

  /**
   * Update totalRows for a session (when actual count becomes known)
   * This is needed because file streaming may not know total rows upfront
   * @param sessionId Session identifier
   * @param totalRows Actual total number of rows
   */
  updateSessionTotalRows(sessionId: string, totalRows: number): void {
    const state = this.sessionStates.get(sessionId);
    
    if (!state) {
      this.logger.debug(`Cannot update totalRows: no session state for ${sessionId}`);
      return;
    }

    if (state.totalRows === totalRows) {
      return; // No change needed
    }

    const oldTotalRows = state.totalRows;
    state.totalRows = totalRows;
    state.updateInterval = this.adaptiveIntervalService.calculateInterval(totalRows);

    this.logger.log(
      `Session ${sessionId} totalRows updated: ${oldTotalRows} -> ${totalRows}, interval=${state.updateInterval}`
    );
  }

  /**
   * Increment progress atomically (thread-safe for concurrent batches)
   * @param sessionId Session identifier
   * @param rowsProcessed Number of rows processed in this batch
   */
  incrementProgress(sessionId: string, rowsProcessed: number): void {
    const state = this.sessionStates.get(sessionId);
    
    if (!state) {
      this.logger.debug(`No session state found for ${sessionId}`);
      return;
    }

    // Atomic increment
    state.lastProcessedRows += rowsProcessed;
    const processedRows = state.lastProcessedRows;

    // Accumulate for database batch update
    this.dbBatchUpdaterService.accumulateProgress(sessionId, rowsProcessed);

    // Calculate current percentage
    const percentage = state.totalRows > 0 
      ? (processedRows / state.totalRows) * 100 
      : 0;

    // Build progress data
    const progressData: ProgressData = {
      sessionId,
      percentage,
      processedRows,
      totalRows: state.totalRows,
      status: UploadStatus.PROCESSING,
    };

    // Apply hybrid strategy
    const decision = this.evaluateStrategies(sessionId, processedRows, percentage, progressData);

    if (decision.shouldEmitWebSocket) {
      this.emitProgress(sessionId, progressData);
      state.webSocketMessagesEmitted++;
    }
  }

  /**
   * Handle progress update with all optimization strategies
   * Applies strategies in sequence: interval -> throttle -> threshold
   * Requirements: 7.1, 7.2, 7.3, 7.4
   * @param sessionId Session identifier
   * @param processedRows Total rows processed so far
   */
  handleProgressUpdate(sessionId: string, processedRows: number): void {
    const state = this.sessionStates.get(sessionId);
    
    if (!state) {
      // Use debug level to avoid log spam when session not yet initialized or already finalized
      this.logger.debug(`No session state found for ${sessionId}`);
      return;
    }

    // Calculate rows processed since last update
    const rowsDelta = processedRows - state.lastProcessedRows;
    state.lastProcessedRows = processedRows;

    // Accumulate for database batch update
    if (rowsDelta > 0) {
      this.dbBatchUpdaterService.accumulateProgress(sessionId, rowsDelta);
    }

    // Calculate current percentage
    const percentage = state.totalRows > 0 
      ? (processedRows / state.totalRows) * 100 
      : 0;

    // Build progress data
    const progressData: ProgressData = {
      sessionId,
      percentage,
      processedRows,
      totalRows: state.totalRows,
      status: UploadStatus.PROCESSING,
    };

    // Apply hybrid strategy
    const decision = this.evaluateStrategies(sessionId, processedRows, percentage, progressData);

    if (decision.shouldEmitWebSocket) {
      this.emitProgress(sessionId, progressData);
      state.webSocketMessagesEmitted++;
    }
  }


  /**
   * Evaluate all optimization strategies
   * Requirements: 7.1, 7.2, 7.3
   * @param sessionId Session identifier
   * @param processedRows Total rows processed
   * @param percentage Current percentage
   * @param progressData Progress data to potentially emit
   * @returns Decision on whether to emit
   */
  private evaluateStrategies(
    sessionId: string,
    processedRows: number,
    percentage: number,
    progressData: ProgressData,
  ): ProgressDecision {
    const blockedBy: ('interval' | 'throttle' | 'threshold')[] = [];
    const state = this.sessionStates.get(sessionId);

    // Boundary cases (0% or 100%) always pass all checks
    if (this.percentageThresholdService.isBoundaryCase(percentage)) {
      return {
        shouldEmitWebSocket: true,
        blockedBy: [],
        progressData,
      };
    }

    // Strategy 1: Check adaptive interval (row count based)
    if (state && !this.adaptiveIntervalService.shouldEmitByInterval(processedRows, state.updateInterval)) {
      blockedBy.push('interval');
    }

    // Strategy 2: Check time throttle (100ms minimum)
    if (!this.throttlerService.canEmit(sessionId)) {
      blockedBy.push('throttle');
      // Store pending progress for later emission
      this.throttlerService.setPendingProgress(sessionId, progressData);
    }

    // Strategy 3: Check percentage threshold (0.5% minimum change)
    if (!this.percentageThresholdService.exceedsThreshold(sessionId, percentage)) {
      blockedBy.push('threshold');
    }

    // Emit only if all strategies pass
    const shouldEmit = blockedBy.length === 0;

    return {
      shouldEmitWebSocket: shouldEmit,
      blockedBy,
      progressData,
    };
  }

  /**
   * Emit progress via WebSocket and record state
   * @param sessionId Session identifier
   * @param progressData Progress data to emit
   */
  private emitProgress(sessionId: string, progressData: ProgressData): void {
    const state = this.sessionStates.get(sessionId);
    
    // Prevent emitting lower percentage than previously emitted (avoid progress jumping backwards)
    if (state && progressData.percentage < state.lastEmittedPercentage) {
      return;
    }

    this.webSocketGateway.emitProgress(sessionId, progressData);
    this.throttlerService.recordEmission(sessionId);
    this.percentageThresholdService.recordPercentage(sessionId, progressData.percentage);
    
    // Track last emitted percentage
    if (state) {
      state.lastEmittedPercentage = progressData.percentage;
    }
  }

  /**
   * Force emit progress (for boundary cases like start/completion)
   * Requirements: 3.3, 3.4
   * @param sessionId Session identifier
   */
  async forceEmit(sessionId: string): Promise<void> {
    const state = this.sessionStates.get(sessionId);
    
    if (!state) {
      this.logger.warn(`Cannot force emit: no session state for ${sessionId}`);
      return;
    }

    const percentage = state.totalRows > 0 
      ? (state.lastProcessedRows / state.totalRows) * 100 
      : 0;

    const progressData: ProgressData = {
      sessionId,
      percentage,
      processedRows: state.lastProcessedRows,
      totalRows: state.totalRows,
      status: percentage >= 100 ? UploadStatus.COMPLETED : UploadStatus.PROCESSING,
    };

    this.emitProgress(sessionId, progressData);
    state.webSocketMessagesEmitted++;

    this.logger.debug(`Force emitted progress for session ${sessionId}: ${percentage}%`);
  }


  /**
   * Finalize session and log metrics
   * Should be called when processing completes
   * Requirements: 8.1, 8.2, 8.3, 8.4
   * @param sessionId Session identifier
   * @returns Progress metrics for the session
   */
  async finalizeSession(sessionId: string): Promise<ProgressMetrics> {
    const state = this.sessionStates.get(sessionId);
    
    if (!state) {
      this.logger.warn(`Cannot finalize: no session state for ${sessionId}`);
      return {
        sessionId,
        totalRows: 0,
        webSocketMessagesEmitted: 0,
        databaseUpdatesPerformed: 0,
        compressionRatio: 0,
        processingTimeMs: 0,
      };
    }

    // Emit final 100% progress before cleanup
    const finalProgressData: ProgressData = {
      sessionId,
      percentage: 100,
      processedRows: state.totalRows,
      totalRows: state.totalRows,
      status: UploadStatus.COMPLETED,
    };
    this.webSocketGateway.emitProgress(sessionId, finalProgressData);
    state.webSocketMessagesEmitted++;

    // Stop database batch timer and flush remaining updates
    await this.dbBatchUpdaterService.stopBatchTimer(sessionId);

    // Calculate metrics
    const processingTimeMs = Date.now() - state.startTime;
    const databaseUpdatesPerformed = this.dbBatchUpdaterService.getDatabaseUpdatesCount(sessionId);
    const compressionRatio = state.webSocketMessagesEmitted > 0
      ? state.totalRows / state.webSocketMessagesEmitted
      : state.totalRows;

    const metrics: ProgressMetrics = {
      sessionId,
      totalRows: state.totalRows,
      webSocketMessagesEmitted: state.webSocketMessagesEmitted,
      databaseUpdatesPerformed,
      compressionRatio,
      processingTimeMs,
    };

    // Log metrics
    this.logger.log(
      `Session ${sessionId} completed: ` +
      `rows=${metrics.totalRows}, ` +
      `wsMessages=${metrics.webSocketMessagesEmitted}, ` +
      `dbUpdates=${metrics.databaseUpdatesPerformed}, ` +
      `compression=${metrics.compressionRatio.toFixed(1)}:1, ` +
      `time=${metrics.processingTimeMs}ms`
    );

    // Warn if compression ratio is below 100:1 for large files
    if (state.totalRows > this.config.mediumFileThreshold && compressionRatio < 100) {
      this.logger.warn(
        `Low compression ratio for large file session ${sessionId}: ${compressionRatio.toFixed(1)}:1 (expected >= 100:1)`
      );
    }

    // Cleanup session state
    this.cleanupSession(sessionId);

    return metrics;
  }

  /**
   * Cleanup all session state
   * @param sessionId Session identifier
   */
  private cleanupSession(sessionId: string): void {
    this.sessionStates.delete(sessionId);
    this.throttlerService.clearSession(sessionId);
    this.percentageThresholdService.clearSession(sessionId);
    this.dbBatchUpdaterService.clearSession(sessionId);
  }

  /**
   * Get session state (for testing/debugging)
   * @param sessionId Session identifier
   */
  getSessionState(sessionId: string): SessionOptimizationState | undefined {
    return this.sessionStates.get(sessionId);
  }

  /**
   * Check if session exists
   * @param sessionId Session identifier
   */
  hasSession(sessionId: string): boolean {
    return this.sessionStates.has(sessionId);
  }

  /**
   * Get active session count (for monitoring)
   */
  getActiveSessionCount(): number {
    return this.sessionStates.size;
  }
}
