import { registerAs } from '@nestjs/config';

export default registerAs('queue', () => ({
  batchSize: parseInt(process.env.QUEUE_BATCH_SIZE || '500', 10),
  retryAttempts: parseInt(process.env.QUEUE_RETRY_ATTEMPTS || '3', 10),
  backoff: {
    type: 'exponential' as const,
    delay: 1000, // Initial delay in ms
  },
}));
