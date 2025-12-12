/**
 * Auto-Scaling Configuration
 * @description Configuration for automatic resource-based scaling
 */

export interface AutoScalingConfig {
  // Thresholds (percentage)
  cpuHighThreshold: number;      // CPU > này sẽ giảm tải (default: 80%)
  cpuLowThreshold: number;       // CPU < này sẽ tăng tải (default: 40%)
  memoryHighThreshold: number;   // RAM > này sẽ giảm tải (default: 80%)
  memoryLowThreshold: number;    // RAM < này sẽ tăng tải (default: 50%)

  // Worker concurrency limits
  minWorkerConcurrency: number;  // Tối thiểu workers (default: 1)
  maxWorkerConcurrency: number;  // Tối đa workers (default: 10)

  // Batch size limits
  minBatchSize: number;          // Tối thiểu records/batch (default: 50)
  maxBatchSize: number;          // Tối đa records/batch (default: 1000)

  // DB pool limits
  minDbPoolSize: number;         // Tối thiểu connections (default: 2)
  maxDbPoolSize: number;         // Tối đa connections (default: 20)

  // Monitoring interval
  checkIntervalMs: number;       // Kiểm tra mỗi X ms (default: 5000)

  // Cooldown period - tránh thay đổi liên tục
  cooldownMs: number;            // Chờ X ms sau mỗi lần điều chỉnh (default: 10000)

  // Scaling step
  scalingStep: number;           // Tăng/giảm bao nhiêu % mỗi lần (default: 20%)
}

export const DEFAULT_AUTO_SCALING_CONFIG: AutoScalingConfig = {
  cpuHighThreshold: 80,
  cpuLowThreshold: 40,
  memoryHighThreshold: 80,
  memoryLowThreshold: 50,

  minWorkerConcurrency: 1,
  maxWorkerConcurrency: 10,

  minBatchSize: 50,
  maxBatchSize: 1000,

  minDbPoolSize: 2,
  maxDbPoolSize: 20,

  checkIntervalMs: 5000,
  cooldownMs: 10000,
  scalingStep: 20,
};

/**
 * Load config from environment variables
 */
export function loadAutoScalingConfig(): AutoScalingConfig {
  const parseEnv = (key: string, defaultVal: number): number => {
    const val = process.env[key];
    if (!val) return defaultVal;
    const parsed = parseFloat(val);
    return isNaN(parsed) ? defaultVal : parsed;
  };

  return {
    cpuHighThreshold: parseEnv('AUTO_SCALE_CPU_HIGH', DEFAULT_AUTO_SCALING_CONFIG.cpuHighThreshold),
    cpuLowThreshold: parseEnv('AUTO_SCALE_CPU_LOW', DEFAULT_AUTO_SCALING_CONFIG.cpuLowThreshold),
    memoryHighThreshold: parseEnv('AUTO_SCALE_MEMORY_HIGH', DEFAULT_AUTO_SCALING_CONFIG.memoryHighThreshold),
    memoryLowThreshold: parseEnv('AUTO_SCALE_MEMORY_LOW', DEFAULT_AUTO_SCALING_CONFIG.memoryLowThreshold),
    minWorkerConcurrency: parseEnv('AUTO_SCALE_MIN_WORKERS', DEFAULT_AUTO_SCALING_CONFIG.minWorkerConcurrency),
    maxWorkerConcurrency: parseEnv('AUTO_SCALE_MAX_WORKERS', DEFAULT_AUTO_SCALING_CONFIG.maxWorkerConcurrency),
    minBatchSize: parseEnv('AUTO_SCALE_MIN_BATCH', DEFAULT_AUTO_SCALING_CONFIG.minBatchSize),
    maxBatchSize: parseEnv('AUTO_SCALE_MAX_BATCH', DEFAULT_AUTO_SCALING_CONFIG.maxBatchSize),
    minDbPoolSize: parseEnv('AUTO_SCALE_MIN_DB_POOL', DEFAULT_AUTO_SCALING_CONFIG.minDbPoolSize),
    maxDbPoolSize: parseEnv('AUTO_SCALE_MAX_DB_POOL', DEFAULT_AUTO_SCALING_CONFIG.maxDbPoolSize),
    checkIntervalMs: parseEnv('AUTO_SCALE_CHECK_INTERVAL', DEFAULT_AUTO_SCALING_CONFIG.checkIntervalMs),
    cooldownMs: parseEnv('AUTO_SCALE_COOLDOWN', DEFAULT_AUTO_SCALING_CONFIG.cooldownMs),
    scalingStep: parseEnv('AUTO_SCALE_STEP', DEFAULT_AUTO_SCALING_CONFIG.scalingStep),
  };
}
