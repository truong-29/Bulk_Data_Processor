import { Injectable } from '@nestjs/common';
import {
  ProgressOptimizationConfig,
  DEFAULT_CONFIG,
} from './progress-optimization.config';

/**
 * State for tracking percentage threshold per session
 */
export interface PercentageThresholdState {
  lastEmittedPercentage: number;
}

/**
 * PercentageThresholdService
 * @description Percentage-based threshold checker for progress updates
 * Only allows updates when percentage change exceeds threshold (default 0.5%)
 * Always allows boundary cases (0% and 100%)
 * Requirements: 3.1, 3.2, 3.3, 3.4
 */
@Injectable()
export class PercentageThresholdService {
  private config: ProgressOptimizationConfig = DEFAULT_CONFIG;
  private sessionStates: Map<string, PercentageThresholdState> = new Map();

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
   * Check if percentage change exceeds threshold
   * Returns true if:
   * - It's a boundary case (0% or 100%)
   * - The change from last emitted percentage >= threshold
   * - No previous percentage recorded (first update)
   * 
   * @param sessionId The session identifier
   * @param currentPercentage Current progress percentage (0-100)
   * @returns true if should emit, false if change is below threshold
   * 
   * Requirements: 3.1, 3.2, 3.3, 3.4
   */
  exceedsThreshold(sessionId: string, currentPercentage: number): boolean {
    // Boundary cases always pass
    if (this.isBoundaryCase(currentPercentage)) {
      return true;
    }

    const state = this.sessionStates.get(sessionId);
    
    // No previous emission, allow first update
    if (!state) {
      return true;
    }

    const percentageChange = Math.abs(currentPercentage - state.lastEmittedPercentage);
    
    return percentageChange >= this.config.percentageThreshold;
  }

  /**
   * Record last emitted percentage for a session
   * Should be called after successfully emitting a progress update
   * 
   * @param sessionId The session identifier
   * @param percentage The percentage that was emitted
   * 
   * Requirements: 3.1, 3.2
   */
  recordPercentage(sessionId: string, percentage: number): void {
    const state = this.sessionStates.get(sessionId);
    
    if (state) {
      state.lastEmittedPercentage = percentage;
    } else {
      this.sessionStates.set(sessionId, {
        lastEmittedPercentage: percentage,
      });
    }
  }

  /**
   * Check if percentage is a boundary case (0% or 100%)
   * Boundary cases should always be emitted regardless of threshold
   * 
   * @param percentage The percentage to check
   * @returns true if 0% or 100%
   * 
   * Requirements: 3.3, 3.4
   */
  isBoundaryCase(percentage: number): boolean {
    return percentage === 0 || percentage === 100;
  }

  /**
   * Clear session data
   * Should be called when a session completes or is cancelled
   * 
   * @param sessionId The session identifier
   */
  clearSession(sessionId: string): void {
    this.sessionStates.delete(sessionId);
  }

  /**
   * Get the number of active sessions (for monitoring/debugging)
   */
  getActiveSessionCount(): number {
    return this.sessionStates.size;
  }

  /**
   * Check if a session has any state
   * @param sessionId The session identifier
   */
  hasSession(sessionId: string): boolean {
    return this.sessionStates.has(sessionId);
  }

  /**
   * Get last emitted percentage for a session
   * @param sessionId The session identifier
   * @returns Last emitted percentage or null if no state
   */
  getLastEmittedPercentage(sessionId: string): number | null {
    const state = this.sessionStates.get(sessionId);
    return state?.lastEmittedPercentage ?? null;
  }

  /**
   * Calculate percentage change from last emitted
   * @param sessionId The session identifier
   * @param currentPercentage Current percentage
   * @returns Absolute percentage change, or currentPercentage if no previous state
   */
  getPercentageChange(sessionId: string, currentPercentage: number): number {
    const state = this.sessionStates.get(sessionId);
    
    if (!state) {
      return currentPercentage;
    }

    return Math.abs(currentPercentage - state.lastEmittedPercentage);
  }
}
