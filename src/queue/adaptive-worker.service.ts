import { Injectable, Logger, OnModuleInit, OnModuleDestroy, Inject, forwardRef } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { Worker, Job } from 'bullmq';
import { QUEUE_NAME } from './queue.constants';
import { BatchJobData, BatchResult } from './queue.types';
import { WorkerService } from './worker.service';
import { AUTO_SCALING_EVENTS, ScalingDecision } from '../system/auto-scaling.service';

/**
 * AdaptiveWorkerService
 * @description Quản lý worker pool với khả năng điều chỉnh concurrency động
 */
@Injectable()
export class AdaptiveWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AdaptiveWorkerService.name);
  private workers: Worker<BatchJobData, BatchResult>[] = [];
  private currentConcurrency: number = 1;
  private isPaused: boolean = false;
  private redisConfig: { host: string; port: number };

  constructor(
    private readonly configService: ConfigService,
    @Inject(forwardRef(() => WorkerService))
    private readonly workerService: WorkerService,
  ) {
    this.redisConfig = {
      host: this.configService.get<string>('redis.host', 'localhost'),
      port: this.configService.get<number>('redis.port', 6379),
    };
  }

  async onModuleInit(): Promise<void> {
    // Khởi tạo với 1 worker, auto-scaling sẽ điều chỉnh sau
    this.currentConcurrency = 1;
    this.logger.log('Adaptive worker service initialized (concurrency managed by main worker)');
  }

  async onModuleDestroy(): Promise<void> {
    await this.closeAllWorkers();
  }

  /**
   * Xử lý khi auto-scaling thay đổi state
   */
  @OnEvent(AUTO_SCALING_EVENTS.STATE_CHANGED)
  async handleScalingChange(decision: ScalingDecision): Promise<void> {
    const newConcurrency = decision.newState.workerConcurrency;
    
    if (newConcurrency !== this.currentConcurrency) {
      this.logger.log(
        `Adjusting worker concurrency: ${this.currentConcurrency} -> ${newConcurrency} ` +
        `(${decision.action}: ${decision.reason})`
      );
      
      await this.adjustConcurrency(newConcurrency);
    }
  }

  /**
   * Điều chỉnh số lượng workers
   * BullMQ không hỗ trợ thay đổi concurrency runtime,
   * nên ta dùng cách pause/resume workers
   */
  private async adjustConcurrency(targetConcurrency: number): Promise<void> {
    const currentWorkerCount = this.workers.length;

    if (targetConcurrency > currentWorkerCount) {
      // Cần thêm workers
      await this.addWorkers(targetConcurrency - currentWorkerCount);
    } else if (targetConcurrency < currentWorkerCount) {
      // Cần giảm workers
      await this.removeWorkers(currentWorkerCount - targetConcurrency);
    }

    this.currentConcurrency = targetConcurrency;
  }

  /**
   * Thêm workers mới
   */
  private async addWorkers(count: number): Promise<void> {
    for (let i = 0; i < count; i++) {
      const worker = new Worker<BatchJobData, BatchResult>(
        QUEUE_NAME,
        async (job: Job<BatchJobData>) => {
          // Delegate xử lý cho WorkerService chính
          return this.workerService.processBatch(job);
        },
        {
          connection: {
            host: this.redisConfig.host,
            port: this.redisConfig.port,
            maxRetriesPerRequest: null,
            enableReadyCheck: false,
          },
          concurrency: 1, // Mỗi worker xử lý 1 job tại một thời điểm
        },
      );

      worker.on('completed', (job, result) => {
        this.logger.debug(`Adaptive worker completed job ${job.id}`);
      });

      worker.on('failed', (job, error) => {
        this.logger.error(`Adaptive worker failed job ${job?.id}: ${error.message}`);
      });

      this.workers.push(worker);
      this.logger.debug(`Added adaptive worker (total: ${this.workers.length})`);
    }
  }

  /**
   * Xóa workers
   */
  private async removeWorkers(count: number): Promise<void> {
    for (let i = 0; i < count && this.workers.length > 0; i++) {
      const worker = this.workers.pop();
      if (worker) {
        await worker.close();
        this.logger.debug(`Removed adaptive worker (remaining: ${this.workers.length})`);
      }
    }
  }

  /**
   * Đóng tất cả workers
   */
  private async closeAllWorkers(): Promise<void> {
    for (const worker of this.workers) {
      await worker.close();
    }
    this.workers = [];
    this.logger.log('All adaptive workers closed');
  }

  /**
   * Pause tất cả workers khi hệ thống quá tải
   */
  @OnEvent(AUTO_SCALING_EVENTS.SCALE_DOWN)
  async handleScaleDown(decision: ScalingDecision): Promise<void> {
    // Nếu đã ở mức tối thiểu và vẫn quá tải, pause workers
    if (decision.newState.workerConcurrency <= 1) {
      const metrics = decision.metrics;
      if (metrics.cpuUsage > 90 || metrics.memoryUsage > 90) {
        await this.pauseWorkers();
      }
    }
  }

  /**
   * Resume workers khi hệ thống ổn định
   */
  @OnEvent(AUTO_SCALING_EVENTS.SCALE_UP)
  async handleScaleUp(): Promise<void> {
    if (this.isPaused) {
      await this.resumeWorkers();
    }
  }

  /**
   * Pause tất cả workers
   */
  async pauseWorkers(): Promise<void> {
    if (this.isPaused) return;

    for (const worker of this.workers) {
      await worker.pause();
    }
    this.isPaused = true;
    this.logger.warn('All adaptive workers paused due to high resource usage');
  }

  /**
   * Resume tất cả workers
   */
  async resumeWorkers(): Promise<void> {
    if (!this.isPaused) return;

    for (const worker of this.workers) {
      worker.resume();
    }
    this.isPaused = false;
    this.logger.log('All adaptive workers resumed');
  }

  /**
   * Lấy thông tin workers hiện tại
   */
  getWorkerInfo(): {
    count: number;
    concurrency: number;
    isPaused: boolean;
  } {
    return {
      count: this.workers.length,
      concurrency: this.currentConcurrency,
      isPaused: this.isPaused,
    };
  }
}
