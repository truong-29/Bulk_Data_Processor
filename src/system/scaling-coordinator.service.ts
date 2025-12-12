import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { AutoScalingService, ScalingDecision, ScalingState, AUTO_SCALING_EVENTS } from './auto-scaling.service';
import { StreamProcessorService } from '../stream/stream-processor.service';

/**
 * ScalingCoordinatorService
 * @description Điều phối việc áp dụng scaling decisions vào các services
 */
@Injectable()
export class ScalingCoordinatorService implements OnModuleInit {
  private readonly logger = new Logger(ScalingCoordinatorService.name);

  constructor(
    private readonly autoScalingService: AutoScalingService,
    private readonly streamProcessor: StreamProcessorService,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.logger.log('Scaling coordinator initialized');
  }

  /**
   * Xử lý khi có thay đổi scaling state
   */
  @OnEvent(AUTO_SCALING_EVENTS.STATE_CHANGED)
  async handleStateChanged(decision: ScalingDecision): Promise<void> {
    this.logger.log(`Applying scaling changes: ${decision.action}`);
    await this.applyScalingState(decision.newState);
  }

  /**
   * Áp dụng scaling state vào các services
   */
  async applyScalingState(state: ScalingState): Promise<void> {
    // 1. Cập nhật batch size cho stream processor
    this.streamProcessor.setConfig({
      batchSize: state.batchSize,
    });
    this.logger.debug(`Stream processor batch size: ${state.batchSize}`);

    // 2. Worker concurrency được quản lý qua event
    // BullMQ worker không hỗ trợ thay đổi concurrency runtime
    // Nhưng ta có thể pause/resume workers hoặc emit event để các service khác xử lý

    // 3. Emit state để các service khác có thể subscribe
    this.logger.log(
      `Scaling state applied: workers=${state.workerConcurrency}, ` +
      `batch=${state.batchSize}, dbPool=${state.dbPoolSize}, ` +
      `throttle=${state.throttleIntervalMs}ms`
    );
  }

  /**
   * Lấy recommended state cho một session mới
   * Các service có thể gọi method này khi bắt đầu xử lý
   */
  getRecommendedState(): ScalingState {
    return this.autoScalingService.getCurrentState();
  }

  /**
   * Kiểm tra xem có nên chấp nhận job mới không
   * Trả về false nếu hệ thống đang quá tải
   */
  async shouldAcceptNewJob(): Promise<{ accept: boolean; reason?: string }> {
    const state = this.autoScalingService.getCurrentState();
    const config = this.autoScalingService.getConfig();

    // Nếu đã scale xuống mức tối thiểu, có thể từ chối job mới
    if (
      state.workerConcurrency <= config.minWorkerConcurrency &&
      state.batchSize <= config.minBatchSize
    ) {
      // Kiểm tra metrics hiện tại
      const history = this.autoScalingService.getMetricsHistory();
      if (history.length > 0) {
        const latest = history[history.length - 1];
        if (latest.cpuUsage > 90 || latest.memoryUsage > 90) {
          return {
            accept: false,
            reason: `Hệ thống đang quá tải (CPU: ${latest.cpuUsage.toFixed(1)}%, RAM: ${latest.memoryUsage.toFixed(1)}%)`,
          };
        }
      }
    }

    return { accept: true };
  }

  /**
   * Lấy thông tin scaling hiện tại để hiển thị
   */
  getScalingInfo(): {
    enabled: boolean;
    currentState: ScalingState;
    metricsHistory: any[];
  } {
    return {
      enabled: this.autoScalingService.isAutoScalingEnabled(),
      currentState: this.autoScalingService.getCurrentState(),
      metricsHistory: this.autoScalingService.getMetricsHistory(),
    };
  }
}
