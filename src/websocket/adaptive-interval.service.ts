import { Injectable } from '@nestjs/common';
import {
  ProgressOptimizationConfig,
  DEFAULT_CONFIG,
} from './progress-optimization.config';

/**
 * AdaptiveIntervalService
 * @description Calculates update intervals based on file size and ensures max messages constraint
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5
 */
@Injectable()
export class AdaptiveIntervalService {
  private config: ProgressOptimizationConfig = DEFAULT_CONFIG;

  /**
   * Update the configuration
   * @param config New configuration to use
   */
  updateConfig(config: ProgressOptimizationConfig): void {
    this.config = config;
  }

  /**
   * Get current configuration
   */
  getConfig(): ProgressOptimizationConfig {
    return this.config;
  }

  /**
   * Calculate the update interval based on total rows
   * - Files < 10,000 rows: interval = 100
   * - Files 10,000 - 100,000 rows: interval = 500
   * - Files >= 100,000 rows: interval = 1,000
   * Also ensures totalRows / interval <= maxWebSocketMessages
   * 
   * @param totalRows Total number of rows in the file
   * @returns The calculated interval (rows between updates)
   * 
   * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5
   */
  calculateInterval(totalRows: number): number {
    if (totalRows <= 0) {
      return 1; // Edge case: emit every row for empty/invalid files
    }

    let interval: number;

    // Determine base interval based on file size thresholds
    if (totalRows < this.config.smallFileThreshold) {
      // Small file: < 10,000 rows
      interval = this.config.smallFileInterval;
    } else if (totalRows < this.config.mediumFileThreshold) {
      // Medium file: 10,000 - 100,000 rows
      interval = this.config.mediumFileInterval;
    } else {
      // Large file: >= 100,000 rows
      interval = this.config.largeFileInterval;
    }

    // Ensure max messages constraint: totalRows / interval <= maxWebSocketMessages
    // This means interval >= totalRows / maxWebSocketMessages
    const minIntervalForMaxMessages = Math.ceil(
      totalRows / this.config.maxWebSocketMessages
    );

    // Use the larger of the two intervals to satisfy both constraints
    return Math.max(interval, minIntervalForMaxMessages);
  }

  /**
   * Check if should emit based on processed row count and interval
   * Emits when processedRows is a multiple of interval
   * 
   * @param processedRows Number of rows processed so far
   * @param interval The update interval
   * @returns true if should emit, false otherwise
   * 
   * Requirements: 1.1, 1.2, 1.3
   */
  shouldEmitByInterval(processedRows: number, interval: number): boolean {
    if (interval <= 0) {
      return true; // Invalid interval, always emit
    }
    if (processedRows <= 0) {
      return false; // No rows processed yet
    }
    return processedRows % interval === 0;
  }
}
