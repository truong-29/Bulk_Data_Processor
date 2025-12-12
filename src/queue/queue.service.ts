import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Job } from 'bullmq';
import { QUEUE_NAME, DEFAULT_JOB_OPTIONS } from './queue.constants';
import { BatchJobData, JobStatus } from './queue.types';

/**
 * QueueService (Producer)
 * @description Service for adding batch jobs to the Redis queue
 * Requirements: 2.2
 */
@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private queue: Queue<BatchJobData>;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const redisHost = this.configService.get<string>('redis.host', 'localhost');
    const redisPort = this.configService.get<number>('redis.port', 6379);

    this.queue = new Queue<BatchJobData>(QUEUE_NAME, {
      connection: {
        host: redisHost,
        port: redisPort,
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
      },
    });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.queue) {
      await this.queue.close();
    }
  }

  /**
   * Add a batch job to the queue
   * Requirements: 2.2 - Create a Job in the Redis queue containing batch data and session ID
   * @param sessionId Session identifier
   * @param batchNumber Current batch number
   * @param records Records to process in this batch
   * @param totalBatches Total number of batches
   * @param totalRows Total rows in the file (for optimized progress tracking)
   */
  async addBatchJob(
    sessionId: string,
    batchNumber: number,
    records: BatchJobData['records'],
    totalBatches: number,
    totalRows?: number,
  ): Promise<Job<BatchJobData>> {
    const jobData: BatchJobData = {
      sessionId,
      batchNumber,
      totalBatches,
      records,
      totalRows,
    };

    return this.queue.add(`batch-${sessionId}-${batchNumber}`, jobData, {
      ...DEFAULT_JOB_OPTIONS,
      attempts: this.configService.get<number>('queue.retryAttempts', 3),
    });
  }


  /**
   * Get the status of a job by ID
   */
  async getJobStatus(jobId: string): Promise<JobStatus | null> {
    const job = await this.queue.getJob(jobId);
    if (!job) {
      return null;
    }

    const state = await job.getState();
    return {
      id: job.id || '',
      state,
      progress: typeof job.progress === 'number' ? job.progress : 0,
      attemptsMade: job.attemptsMade,
      failedReason: job.failedReason,
    };
  }

  /**
   * Get queue metrics
   */
  async getQueueMetrics(): Promise<{
    waiting: number;
    active: number;
    completed: number;
    failed: number;
  }> {
    const [waiting, active, completed, failed] = await Promise.all([
      this.queue.getWaitingCount(),
      this.queue.getActiveCount(),
      this.queue.getCompletedCount(),
      this.queue.getFailedCount(),
    ]);

    return { waiting, active, completed, failed };
  }

  /**
   * Get the underlying queue instance (for testing)
   */
  getQueue(): Queue<BatchJobData> {
    return this.queue;
  }
}
