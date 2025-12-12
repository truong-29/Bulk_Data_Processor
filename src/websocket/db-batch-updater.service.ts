/**
 * Database Batch Updater Service
 * @description Service to batch database updates for progress tracking
 * Requirements: 4.1, 4.2, 4.3, 4.4
 */

import { Injectable, Logger } from '@nestjs/common';
import { UploadSessionRepository } from '../repositories/upload-session.repository';
import { DEFAULT_CONFIG, ProgressOptimizationConfig } from './progress-optimization.config';

/**
 * State for tracking batch updates per session
 */
export interface BatchUpdateState {
  accumulatedRows: number;
  lastDbUpdateTime: number;
  timer: ReturnType<typeof setInterval> | null;
  databaseUpdatesPerformed: number;
}

/**
 * DbBatchUpdaterService
 * @description Batches database updates to reduce DB load
 * Instead of updating DB for every row, accumulates progress and flushes periodically
 */
@Injectable()
export class DbBatchUpdaterService {
  private readonly logger = new Logger(DbBatchUpdaterService.name);
  private readonly sessionStates = new Map<string, BatchUpdateState>();
  private config: ProgressOptimizationConfig = DEFAULT_CONFIG;

  constructor(
    private readonly uploadSessionRepository: UploadSessionRepository,
  ) {}

  /**
   * Update configuration (for hot reload support)
   */
  updateConfig(config: Partial<ProgressOptimizationConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): ProgressOptimizationConfig {
    return this.config;
  }

  /**
   * Accumulate progress for batch update
   * Requirements: 4.1, 4.2
   * @param sessionId Session identifier
   * @param rowsProcessed Number of rows processed in this update
   */
  accumulateProgress(sessionId: string, rowsProcessed: number): void {
    let state = this.sessionStates.get(sessionId);
    
    if (!state) {
      state = {
        accumulatedRows: 0,
        lastDbUpdateTime: Date.now(),
        timer: null,
        databaseUpdatesPerformed: 0,
      };
      this.sessionStates.set(sessionId, state);
    }

    state.accumulatedRows += rowsProcessed;
  }


  /**
   * Flush pending updates to database with retry logic
   * Requirements: 4.2, 4.4
   * @param sessionId Session identifier
   * @param maxRetries Maximum number of retry attempts (default: 3)
   */
  async flushUpdates(sessionId: string, maxRetries: number = 3): Promise<void> {
    const state = this.sessionStates.get(sessionId);
    
    if (!state || state.accumulatedRows === 0) {
      return;
    }

    const rowsToFlush = state.accumulatedRows;
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await this.uploadSessionRepository.incrementProcessedRows(sessionId, rowsToFlush);
        
        // Update state on success
        state.accumulatedRows = 0;
        state.lastDbUpdateTime = Date.now();
        state.databaseUpdatesPerformed++;
        
        this.logger.debug(
          `Flushed ${rowsToFlush} rows for session ${sessionId} (attempt ${attempt})`
        );
        return;
      } catch (error) {
        lastError = error as Error;
        this.logger.warn(
          `Database update failed for session ${sessionId} (attempt ${attempt}/${maxRetries}): ${lastError.message}`
        );
        
        if (attempt < maxRetries) {
          // Exponential backoff: 100ms, 200ms, 400ms...
          const delay = 100 * Math.pow(2, attempt - 1);
          await this.delay(delay);
        }
      }
    }

    // All retries failed - log error but don't lose data
    this.logger.error(
      `Failed to flush ${rowsToFlush} rows for session ${sessionId} after ${maxRetries} attempts`,
      lastError?.stack
    );
    // Keep accumulated rows for next flush attempt
  }

  /**
   * Start batch timer for session
   * Timer fires every dbBatchIntervalMs (default 1 second)
   * Requirements: 4.1
   * @param sessionId Session identifier
   */
  startBatchTimer(sessionId: string): void {
    let state = this.sessionStates.get(sessionId);
    
    if (!state) {
      state = {
        accumulatedRows: 0,
        lastDbUpdateTime: Date.now(),
        timer: null,
        databaseUpdatesPerformed: 0,
      };
      this.sessionStates.set(sessionId, state);
    }

    // Clear existing timer if any
    if (state.timer) {
      clearInterval(state.timer);
    }

    // Start new timer
    state.timer = setInterval(async () => {
      await this.flushUpdates(sessionId);
    }, this.config.dbBatchIntervalMs);

    this.logger.debug(
      `Started batch timer for session ${sessionId} (interval: ${this.config.dbBatchIntervalMs}ms)`
    );
  }

  /**
   * Stop batch timer and flush any pending updates
   * Requirements: 4.3
   * @param sessionId Session identifier
   */
  async stopBatchTimer(sessionId: string): Promise<void> {
    const state = this.sessionStates.get(sessionId);
    
    if (!state) {
      return;
    }

    // Clear timer
    if (state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }

    // Final flush
    await this.flushUpdates(sessionId);

    this.logger.debug(
      `Stopped batch timer for session ${sessionId}, total DB updates: ${state.databaseUpdatesPerformed}`
    );
  }

  /**
   * Get metrics for a session
   * @param sessionId Session identifier
   * @returns Number of database updates performed, or 0 if session not found
   */
  getDatabaseUpdatesCount(sessionId: string): number {
    const state = this.sessionStates.get(sessionId);
    return state?.databaseUpdatesPerformed ?? 0;
  }

  /**
   * Get accumulated rows pending flush
   * @param sessionId Session identifier
   * @returns Number of accumulated rows, or 0 if session not found
   */
  getAccumulatedRows(sessionId: string): number {
    const state = this.sessionStates.get(sessionId);
    return state?.accumulatedRows ?? 0;
  }

  /**
   * Clear session state (cleanup)
   * @param sessionId Session identifier
   */
  clearSession(sessionId: string): void {
    const state = this.sessionStates.get(sessionId);
    
    if (state?.timer) {
      clearInterval(state.timer);
    }
    
    this.sessionStates.delete(sessionId);
  }

  /**
   * Helper method for delay (used in retry logic)
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
