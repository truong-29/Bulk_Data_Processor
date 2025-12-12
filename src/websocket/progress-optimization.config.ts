/**
 * Progress Optimization Configuration
 * @description Configuration for progress update optimization strategies
 * Requirements: 6.1, 6.2, 6.3
 */

/**
 * Configuration interface for progress update optimization
 * Defines all thresholds and intervals for the hybrid optimization strategy
 */
export interface ProgressOptimizationConfig {
  // Adaptive interval thresholds (row counts)
  smallFileThreshold: number;      // Files below this are "small"
  mediumFileThreshold: number;     // Files below this are "medium", above are "large"
  
  // Update intervals (rows between updates)
  smallFileInterval: number;       // Interval for small files
  mediumFileInterval: number;      // Interval for medium files
  largeFileInterval: number;       // Interval for large files
  
  // Time-based throttling
  throttleIntervalMs: number;      // Minimum ms between WebSocket emissions
  
  // Percentage threshold
  percentageThreshold: number;     // Minimum % change to trigger update
  
  // Database batching
  dbBatchIntervalMs: number;       // Interval for database batch updates
  
  // Max messages constraint
  maxWebSocketMessages: number;    // Maximum WebSocket messages per session
}

/**
 * Default configuration values
 * These provide sensible defaults for most use cases
 */
export const DEFAULT_CONFIG: ProgressOptimizationConfig = {
  smallFileThreshold: 10_000,
  mediumFileThreshold: 100_000,
  smallFileInterval: 100,
  mediumFileInterval: 500,
  largeFileInterval: 1_000,
  throttleIntervalMs: 100,
  percentageThreshold: 0.5,
  dbBatchIntervalMs: 1_000,
  maxWebSocketMessages: 1_000,
};

/**
 * Parse a numeric environment variable with fallback to default
 */
function parseEnvNumber(envValue: string | undefined, defaultValue: number): number {
  if (envValue === undefined || envValue === '') {
    return defaultValue;
  }
  const parsed = parseFloat(envValue);
  if (isNaN(parsed) || parsed < 0) {
    return defaultValue;
  }
  return parsed;
}

/**
 * Load configuration from environment variables with fallback to defaults
 * Supports hot reload by re-reading environment variables
 * @returns ProgressOptimizationConfig with values from env or defaults
 */
export function loadConfigFromEnv(): ProgressOptimizationConfig {
  return {
    smallFileThreshold: parseEnvNumber(
      process.env.PROGRESS_SMALL_FILE_THRESHOLD,
      DEFAULT_CONFIG.smallFileThreshold
    ),
    mediumFileThreshold: parseEnvNumber(
      process.env.PROGRESS_MEDIUM_FILE_THRESHOLD,
      DEFAULT_CONFIG.mediumFileThreshold
    ),
    smallFileInterval: parseEnvNumber(
      process.env.PROGRESS_SMALL_FILE_INTERVAL,
      DEFAULT_CONFIG.smallFileInterval
    ),
    mediumFileInterval: parseEnvNumber(
      process.env.PROGRESS_MEDIUM_FILE_INTERVAL,
      DEFAULT_CONFIG.mediumFileInterval
    ),
    largeFileInterval: parseEnvNumber(
      process.env.PROGRESS_LARGE_FILE_INTERVAL,
      DEFAULT_CONFIG.largeFileInterval
    ),
    throttleIntervalMs: parseEnvNumber(
      process.env.PROGRESS_THROTTLE_INTERVAL_MS,
      DEFAULT_CONFIG.throttleIntervalMs
    ),
    percentageThreshold: parseEnvNumber(
      process.env.PROGRESS_PERCENTAGE_THRESHOLD,
      DEFAULT_CONFIG.percentageThreshold
    ),
    dbBatchIntervalMs: parseEnvNumber(
      process.env.PROGRESS_DB_BATCH_INTERVAL_MS,
      DEFAULT_CONFIG.dbBatchIntervalMs
    ),
    maxWebSocketMessages: parseEnvNumber(
      process.env.PROGRESS_MAX_WEBSOCKET_MESSAGES,
      DEFAULT_CONFIG.maxWebSocketMessages
    ),
  };
}

/**
 * Merge partial config with defaults
 * Used for runtime config updates (hot reload)
 * @param partial Partial configuration to merge
 * @param base Base configuration (defaults to DEFAULT_CONFIG)
 * @returns Complete configuration with merged values
 */
export function mergeConfig(
  partial: Partial<ProgressOptimizationConfig>,
  base: ProgressOptimizationConfig = DEFAULT_CONFIG
): ProgressOptimizationConfig {
  return {
    smallFileThreshold: partial.smallFileThreshold ?? base.smallFileThreshold,
    mediumFileThreshold: partial.mediumFileThreshold ?? base.mediumFileThreshold,
    smallFileInterval: partial.smallFileInterval ?? base.smallFileInterval,
    mediumFileInterval: partial.mediumFileInterval ?? base.mediumFileInterval,
    largeFileInterval: partial.largeFileInterval ?? base.largeFileInterval,
    throttleIntervalMs: partial.throttleIntervalMs ?? base.throttleIntervalMs,
    percentageThreshold: partial.percentageThreshold ?? base.percentageThreshold,
    dbBatchIntervalMs: partial.dbBatchIntervalMs ?? base.dbBatchIntervalMs,
    maxWebSocketMessages: partial.maxWebSocketMessages ?? base.maxWebSocketMessages,
  };
}

/**
 * Validate configuration values
 * @param config Configuration to validate
 * @returns true if valid, throws error if invalid
 */
export function validateConfig(config: ProgressOptimizationConfig): boolean {
  if (config.smallFileThreshold <= 0) {
    throw new Error('smallFileThreshold must be positive');
  }
  if (config.mediumFileThreshold <= config.smallFileThreshold) {
    throw new Error('mediumFileThreshold must be greater than smallFileThreshold');
  }
  if (config.smallFileInterval <= 0) {
    throw new Error('smallFileInterval must be positive');
  }
  if (config.mediumFileInterval <= 0) {
    throw new Error('mediumFileInterval must be positive');
  }
  if (config.largeFileInterval <= 0) {
    throw new Error('largeFileInterval must be positive');
  }
  if (config.throttleIntervalMs < 0) {
    throw new Error('throttleIntervalMs must be non-negative');
  }
  if (config.percentageThreshold < 0 || config.percentageThreshold > 100) {
    throw new Error('percentageThreshold must be between 0 and 100');
  }
  if (config.dbBatchIntervalMs <= 0) {
    throw new Error('dbBatchIntervalMs must be positive');
  }
  if (config.maxWebSocketMessages <= 0) {
    throw new Error('maxWebSocketMessages must be positive');
  }
  return true;
}
