import { Injectable } from '@nestjs/common';
import { ProgressData } from './websocket.types';
import {
  ProgressOptimizationConfig,
  DEFAULT_CONFIG,
} from './progress-optimization.config';

/**
 * Throttler state for a single session
 */
export interface ThrottlerState {
  lastEmitTime: number;
  pendingProgress: ProgressData | null;
}

/**
 * ThrottlerService
 * @description Time-based throttling for WebSocket progress emissions
 * Enforces minimum interval between consecutive emissions (default 100ms)
 * Requirements: 2.1, 2.2, 2.3, 2.4
 */
@Injectable()
export class ThrottlerService {
  private config: ProgressOptimizationConfig = DEFAULT_CONFIG;
  private sessionStates: Map<string, ThrottlerState> = new Map();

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
   * Check if enough time has passed since last emit for a session
   * Returns true if at least throttleIntervalMs (default 100ms) has passed
   * 
   * @param sessionId The session identifier
   * @returns true if can emit, false if still within throttle window
   * 
   * Requirements: 2.1
   */
  canEmit(sessionId: string): boolean {
    const state = this.sessionStates.get(sessionId);
    
    if (!state) {
      // No previous emission, can emit
      return true;
    }

    const now = Date.now();
    const timeSinceLastEmit = now - state.lastEmitTime;
    
    return timeSinceLastEmit >= this.config.throttleIntervalMs;
  }


  /**
   * Record emission time for a session
   * Should be called after successfully emitting a WebSocket message
   * 
   * @param sessionId The session identifier
   * 
   * Requirements: 2.1
   */
  recordEmission(sessionId: string): void {
    const now = Date.now();
    const state = this.sessionStates.get(sessionId);
    
    if (state) {
      state.lastEmitTime = now;
      state.pendingProgress = null; // Clear pending after emission
    } else {
      this.sessionStates.set(sessionId, {
        lastEmitTime: now,
        pendingProgress: null,
      });
    }
  }

  /**
   * Get pending progress data for a session
   * Returns the most recent progress data that was stored while throttled
   * 
   * @param sessionId The session identifier
   * @returns The pending progress data or null if none
   * 
   * Requirements: 2.2, 2.3
   */
  getPendingProgress(sessionId: string): ProgressData | null {
    const state = this.sessionStates.get(sessionId);
    return state?.pendingProgress ?? null;
  }

  /**
   * Store pending progress data for a session
   * Called when an emission is blocked by throttling
   * Only stores the most recent progress data (overwrites previous)
   * 
   * @param sessionId The session identifier
   * @param data The progress data to store
   * 
   * Requirements: 2.2, 2.4
   */
  setPendingProgress(sessionId: string, data: ProgressData): void {
    const state = this.sessionStates.get(sessionId);
    
    if (state) {
      state.pendingProgress = data;
    } else {
      this.sessionStates.set(sessionId, {
        lastEmitTime: 0, // No emission yet
        pendingProgress: data,
      });
    }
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
   * Get time remaining until next emission is allowed
   * @param sessionId The session identifier
   * @returns Time in ms until can emit, 0 if can emit now
   */
  getTimeUntilCanEmit(sessionId: string): number {
    const state = this.sessionStates.get(sessionId);
    
    if (!state) {
      return 0;
    }

    const now = Date.now();
    const timeSinceLastEmit = now - state.lastEmitTime;
    const remaining = this.config.throttleIntervalMs - timeSinceLastEmit;
    
    return Math.max(0, remaining);
  }
}
