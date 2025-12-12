import { Controller, Get, Post, Body, Patch } from '@nestjs/common';
import { SystemService } from './system.service';
import { AutoScalingService, ScalingState } from './auto-scaling.service';
import { ScalingCoordinatorService } from './scaling-coordinator.service';
import { AutoScalingConfig } from './auto-scaling.config';

@Controller('system')
export class SystemController {
  constructor(
    private readonly systemService: SystemService,
    private readonly autoScalingService: AutoScalingService,
    private readonly scalingCoordinator: ScalingCoordinatorService,
  ) {}

  @Get('metrics')
  async getMetrics() {
    return this.systemService.getMetrics();
  }

  /**
   * Lấy thông tin auto-scaling hiện tại
   */
  @Get('auto-scaling')
  getAutoScalingInfo() {
    return {
      enabled: this.autoScalingService.isAutoScalingEnabled(),
      currentState: this.autoScalingService.getCurrentState(),
      config: this.autoScalingService.getConfig(),
      metricsHistory: this.autoScalingService.getMetricsHistory(),
    };
  }

  /**
   * Lấy scaling state hiện tại
   */
  @Get('auto-scaling/state')
  getScalingState(): ScalingState {
    return this.autoScalingService.getCurrentState();
  }

  /**
   * Bật/tắt auto-scaling
   */
  @Post('auto-scaling/toggle')
  toggleAutoScaling(@Body() body: { enabled: boolean }) {
    this.autoScalingService.setEnabled(body.enabled);
    return {
      success: true,
      enabled: this.autoScalingService.isAutoScalingEnabled(),
    };
  }

  /**
   * Cập nhật config auto-scaling với validation
   */
  @Patch('auto-scaling/config')
  updateConfig(@Body() config: Partial<AutoScalingConfig>) {
    const currentConfig = this.autoScalingService.getConfig();
    const newConfig = { ...currentConfig, ...config };

    // Validation: High threshold phải > Low threshold
    if (newConfig.cpuHighThreshold <= newConfig.cpuLowThreshold) {
      return {
        success: false,
        error: `CPU High (${newConfig.cpuHighThreshold}%) phải lớn hơn CPU Low (${newConfig.cpuLowThreshold}%)`,
      };
    }

    if (newConfig.memoryHighThreshold <= newConfig.memoryLowThreshold) {
      return {
        success: false,
        error: `Memory High (${newConfig.memoryHighThreshold}%) phải lớn hơn Memory Low (${newConfig.memoryLowThreshold}%)`,
      };
    }

    // Validation: Thresholds phải trong khoảng 0-100
    if (newConfig.cpuHighThreshold < 0 || newConfig.cpuHighThreshold > 100) {
      return {
        success: false,
        error: 'CPU High threshold phải trong khoảng 0-100%',
      };
    }

    if (newConfig.memoryHighThreshold < 0 || newConfig.memoryHighThreshold > 100) {
      return {
        success: false,
        error: 'Memory High threshold phải trong khoảng 0-100%',
      };
    }

    // Validation: Min phải < Max cho workers, batch, db pool
    if (newConfig.minWorkerConcurrency >= newConfig.maxWorkerConcurrency) {
      return {
        success: false,
        error: 'Min workers phải nhỏ hơn Max workers',
      };
    }

    if (newConfig.minBatchSize >= newConfig.maxBatchSize) {
      return {
        success: false,
        error: 'Min batch size phải nhỏ hơn Max batch size',
      };
    }

    if (newConfig.minDbPoolSize >= newConfig.maxDbPoolSize) {
      return {
        success: false,
        error: 'Min DB pool phải nhỏ hơn Max DB pool',
      };
    }

    this.autoScalingService.updateConfig(config);
    return {
      success: true,
      config: this.autoScalingService.getConfig(),
    };
  }

  /**
   * Force scale up/down để test
   */
  @Post('auto-scaling/force')
  forceScale(@Body() body: { action: 'up' | 'down' }) {
    const newState = this.autoScalingService.forceScale(body.action);
    return {
      success: true,
      action: body.action,
      newState,
    };
  }

  /**
   * Kiểm tra xem có nên chấp nhận job mới không
   */
  @Get('auto-scaling/can-accept')
  async canAcceptNewJob() {
    return this.scalingCoordinator.shouldAcceptNewJob();
  }

  /**
   * Trigger kiểm tra và scale ngay lập tức
   */
  @Post('auto-scaling/check')
  async triggerCheck() {
    const decision = await this.autoScalingService.checkAndScale();
    return {
      success: true,
      decision,
    };
  }
}
