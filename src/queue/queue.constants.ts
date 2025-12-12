/**
 * Queue Constants
 * @description Constants for BullMQ queue configuration
 * Requirements: 6.1, 6.3
 */

export const QUEUE_NAME = 'bulk-data-processor';

export const DEFAULT_JOB_OPTIONS = {
  attempts: 3,
  backoff: {
    type: 'exponential' as const,
    delay: 1000, // Initial delay: 1s, then 2s, then 4s
  },
  removeOnComplete: true,
  removeOnFail: false,
};

export const WORKER_CONCURRENCY = 5;
