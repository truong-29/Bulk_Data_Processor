/**
 * WebSocket Module
 * @description Module for WebSocket gateway and real-time updates
 * Requirements: 4.1, 4.3, 4.4, 7.1, 7.2, 7.3, 7.4
 */

import { Module, forwardRef } from '@nestjs/common';
import { WebSocketGateway } from './websocket.gateway';
import { ProgressService } from './progress.service';
import { AdaptiveIntervalService } from './adaptive-interval.service';
import { ThrottlerService } from './throttler.service';
import { PercentageThresholdService } from './percentage-threshold.service';
import { DbBatchUpdaterService } from './db-batch-updater.service';
import { OptimizedProgressService } from './optimized-progress.service';
import { QueueModule } from '../queue/queue.module';
import { RepositoriesModule } from '../repositories';

@Module({
  imports: [
    forwardRef(() => QueueModule),
    RepositoriesModule,
  ],
  providers: [
    WebSocketGateway,
    ProgressService,
    AdaptiveIntervalService,
    ThrottlerService,
    PercentageThresholdService,
    DbBatchUpdaterService,
    OptimizedProgressService,
  ],
  exports: [
    WebSocketGateway,
    ProgressService,
    OptimizedProgressService,
  ],
})
export class WebSocketModule {}
