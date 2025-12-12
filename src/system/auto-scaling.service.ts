import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SystemService, SystemMetrics } from './system.service';
import {
  AutoScalingConfig,
  DEFAULT_AUTO_SCALING_CONFIG,
  loadAutoScalingConfig,
} from './auto-scaling.config';

export interface ScalingState {
  workerConcurrency: number;
  batchSize: number;
  dbPoolSize: number;
  throttleIntervalMs: number;
}

export interface ScalingDecision {
  action: 'scale_up' | 'scale_down' | 'maintain';
  reason: string;
  metrics: SystemMetrics;
  previousState: ScalingState;
  newState: ScalingState;
}

export const AUTO_SCALING_EVENTS = {
  SCALE_UP: 'auto-scaling.scale-up',
  SCALE_DOWN: 'auto-scaling.scale-down',
  STATE_CHANGED: 'auto-scaling.state-changed',
  METRICS_UPDATE: 'auto-scaling.metrics-update',
};

/**
 * AutoScalingService
 * @description Tự động điều chỉnh tải dựa trên CPU và RAM
 * Đảm bảo CPU và RAM luôn < 80%
 */
@Injectable()
export class AutoScalingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AutoScalingService.name);
  private config: AutoScalingConfig;
  private currentState: ScalingState;
  private checkInterval: NodeJS.Timeout | null = null;
  private lastScaleTime: number = 0;
  private isEnabled: boolean = true;
  private metricsHistory: SystemMetrics[] = [];
  private readonly historySize = 5; // Lưu 5 lần đo gần nhất để tính trung bình

  constructor(
    private readonly systemService: SystemService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.config = loadAutoScalingConfig();
    this.currentState = this.getInitialState();
  }

  async onModuleInit(): Promise<void> {
    if (process.env.AUTO_SCALING_ENABLED === 'false') {
      this.isEnabled = false;
      this.logger.log('Auto-scaling is disabled');
      return;
    }

    this.logger.log('Auto-scaling service initialized');
    this.startMonitoring();
  }

  onModuleDestroy(): void {
    this.stopMonitoring();
  }

  /**
   * Lấy trạng thái ban đầu dựa trên cấu hình
   */
  private getInitialState(): ScalingState {
    return {
      workerConcurrency: 5, // Default từ queue.constants.ts
      batchSize: 100,       // Default từ stream-processor
      dbPoolSize: 10,       // Giữa min và max
      throttleIntervalMs: 100,
    };
  }


  /**
   * Bắt đầu monitoring
   */
  private startMonitoring(): void {
    this.logger.log(`Starting auto-scaling monitoring (interval: ${this.config.checkIntervalMs}ms)`);
    
    this.checkInterval = setInterval(async () => {
      await this.checkAndScale();
    }, this.config.checkIntervalMs);
  }

  /**
   * Dừng monitoring
   */
  private stopMonitoring(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
      this.logger.log('Auto-scaling monitoring stopped');
    }
  }

  /**
   * Kiểm tra metrics và điều chỉnh nếu cần
   */
  async checkAndScale(): Promise<ScalingDecision | null> {
    if (!this.isEnabled) return null;

    try {
      const metrics = await this.systemService.getMetrics();
      this.updateMetricsHistory(metrics);

      // Emit metrics update event
      this.eventEmitter.emit(AUTO_SCALING_EVENTS.METRICS_UPDATE, metrics);

      // Tính trung bình để tránh phản ứng với spike tạm thời
      const avgMetrics = this.getAverageMetrics();

      // Kiểm tra cooldown
      const now = Date.now();
      if (now - this.lastScaleTime < this.config.cooldownMs) {
        return null;
      }

      // Quyết định scaling
      const decision = this.makeScalingDecision(avgMetrics);

      if (decision.action !== 'maintain') {
        this.lastScaleTime = now;
        this.currentState = decision.newState;
        
        this.logger.log(
          `Auto-scaling: ${decision.action} - ${decision.reason} ` +
          `(CPU: ${avgMetrics.cpuUsage.toFixed(1)}%, RAM: ${avgMetrics.memoryUsage.toFixed(1)}%)`
        );

        // Emit events
        this.eventEmitter.emit(AUTO_SCALING_EVENTS.STATE_CHANGED, decision);
        
        if (decision.action === 'scale_up') {
          this.eventEmitter.emit(AUTO_SCALING_EVENTS.SCALE_UP, decision);
        } else {
          this.eventEmitter.emit(AUTO_SCALING_EVENTS.SCALE_DOWN, decision);
        }
      }

      return decision;
    } catch (error) {
      this.logger.error(`Auto-scaling check failed: ${(error as Error).message}`);
      return null;
    }
  }

  /**
   * Cập nhật lịch sử metrics
   */
  private updateMetricsHistory(metrics: SystemMetrics): void {
    this.metricsHistory.push(metrics);
    if (this.metricsHistory.length > this.historySize) {
      this.metricsHistory.shift();
    }
  }

  /**
   * Tính trung bình metrics
   */
  private getAverageMetrics(): SystemMetrics {
    if (this.metricsHistory.length === 0) {
      return { cpuUsage: 0, memoryUsage: 0, memoryTotal: 0, memoryUsed: 0 };
    }

    const sum = this.metricsHistory.reduce(
      (acc, m) => ({
        cpuUsage: acc.cpuUsage + m.cpuUsage,
        memoryUsage: acc.memoryUsage + m.memoryUsage,
        memoryTotal: m.memoryTotal,
        memoryUsed: acc.memoryUsed + m.memoryUsed,
      }),
      { cpuUsage: 0, memoryUsage: 0, memoryTotal: 0, memoryUsed: 0 }
    );

    const count = this.metricsHistory.length;
    return {
      cpuUsage: sum.cpuUsage / count,
      memoryUsage: sum.memoryUsage / count,
      memoryTotal: sum.memoryTotal,
      memoryUsed: sum.memoryUsed / count,
    };
  }

  /**
   * Quyết định scaling dựa trên metrics
   */
  private makeScalingDecision(metrics: SystemMetrics): ScalingDecision {
    const previousState = { ...this.currentState };
    let newState = { ...this.currentState };
    let action: 'scale_up' | 'scale_down' | 'maintain' = 'maintain';
    let reason = '';

    const { cpuUsage, memoryUsage } = metrics;
    const { cpuHighThreshold, cpuLowThreshold, memoryHighThreshold, memoryLowThreshold } = this.config;

    // Ưu tiên giảm tải nếu vượt ngưỡng cao
    if (cpuUsage > cpuHighThreshold || memoryUsage > memoryHighThreshold) {
      action = 'scale_down';
      reason = cpuUsage > cpuHighThreshold 
        ? `CPU cao (${cpuUsage.toFixed(1)}% > ${cpuHighThreshold}%)`
        : `RAM cao (${memoryUsage.toFixed(1)}% > ${memoryHighThreshold}%)`;
      newState = this.scaleDown(previousState);
    }
    // Tăng tải nếu dưới ngưỡng thấp
    else if (cpuUsage < cpuLowThreshold && memoryUsage < memoryLowThreshold) {
      action = 'scale_up';
      reason = `Tài nguyên thấp (CPU: ${cpuUsage.toFixed(1)}%, RAM: ${memoryUsage.toFixed(1)}%)`;
      newState = this.scaleUp(previousState);
    }

    return { action, reason, metrics, previousState, newState };
  }

  /**
   * Giảm tải
   */
  private scaleDown(state: ScalingState): ScalingState {
    const step = this.config.scalingStep / 100;
    
    return {
      workerConcurrency: Math.max(
        this.config.minWorkerConcurrency,
        Math.floor(state.workerConcurrency * (1 - step))
      ),
      batchSize: Math.max(
        this.config.minBatchSize,
        Math.floor(state.batchSize * (1 - step))
      ),
      dbPoolSize: Math.max(
        this.config.minDbPoolSize,
        Math.floor(state.dbPoolSize * (1 - step))
      ),
      throttleIntervalMs: Math.min(500, state.throttleIntervalMs + 50), // Tăng throttle = giảm tải
    };
  }

  /**
   * Tăng tải
   */
  private scaleUp(state: ScalingState): ScalingState {
    const step = this.config.scalingStep / 100;
    
    return {
      workerConcurrency: Math.min(
        this.config.maxWorkerConcurrency,
        Math.ceil(state.workerConcurrency * (1 + step))
      ),
      batchSize: Math.min(
        this.config.maxBatchSize,
        Math.ceil(state.batchSize * (1 + step))
      ),
      dbPoolSize: Math.min(
        this.config.maxDbPoolSize,
        Math.ceil(state.dbPoolSize * (1 + step))
      ),
      throttleIntervalMs: Math.max(50, state.throttleIntervalMs - 25), // Giảm throttle = tăng tải
    };
  }

  /**
   * Lấy trạng thái hiện tại
   */
  getCurrentState(): ScalingState {
    return { ...this.currentState };
  }

  /**
   * Lấy config hiện tại
   */
  getConfig(): AutoScalingConfig {
    return { ...this.config };
  }

  /**
   * Cập nhật config runtime
   */
  updateConfig(partial: Partial<AutoScalingConfig>): void {
    this.config = { ...this.config, ...partial };
    this.logger.log('Auto-scaling config updated');
  }

  /**
   * Bật/tắt auto-scaling
   */
  setEnabled(enabled: boolean): void {
    this.isEnabled = enabled;
    if (enabled && !this.checkInterval) {
      this.startMonitoring();
    } else if (!enabled && this.checkInterval) {
      this.stopMonitoring();
    }
    this.logger.log(`Auto-scaling ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Kiểm tra trạng thái enabled
   */
  isAutoScalingEnabled(): boolean {
    return this.isEnabled;
  }

  /**
   * Lấy metrics history
   */
  getMetricsHistory(): SystemMetrics[] {
    return [...this.metricsHistory];
  }

  /**
   * Force scale để test
   */
  forceScale(action: 'up' | 'down'): ScalingState {
    const previousState = { ...this.currentState };
    this.currentState = action === 'up' 
      ? this.scaleUp(previousState) 
      : this.scaleDown(previousState);
    
    this.logger.log(`Force scale ${action}: workers=${this.currentState.workerConcurrency}, batch=${this.currentState.batchSize}`);
    return this.currentState;
  }
}
